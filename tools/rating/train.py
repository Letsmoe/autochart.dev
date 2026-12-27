"""Compares ways to estimate stars on held-out mappers and writes the weights of the small network.

    python -I tools/rating/train.py features.jsonl [--extra embeddings.npz] [--weights starWeights.json --version 1]

`--extra` holds an array `values` with one row for each line of the features, to test other features beside them.
"""

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

import numpy
import torch
from torch import nn

FOLDS = 5
ENSEMBLE_SIZE = 4
HIDDEN_SIZE = 32
EPOCHS = 400
BEAT_LEADER_WEIGHT = 0.3
CLAMP_QUANTILE = 0.002


@dataclass
class Charts:
    names: list[str]
    features: numpy.ndarray
    stars: numpy.ndarray
    mappers: numpy.ndarray
    songs: numpy.ndarray


@dataclass
class Scaling:
    low: numpy.ndarray
    high: numpy.ndarray
    mean: numpy.ndarray
    deviation: numpy.ndarray

    def apply(self, features):
        return (numpy.clip(features, self.low, self.high) - self.mean) / self.deviation


def star_values(row):
    values = [row.get("scoreSaberStars"), row.get("beatLeaderStars")]
    return [value if value else numpy.nan for value in values]


def read_charts(path):
    rows = [json.loads(line) for line in Path(path).read_text().splitlines()]
    names = list(rows[0]["features"])
    return Charts(
        names=names,
        features=numpy.array([[row["features"][name] for name in names] for row in rows]),
        stars=numpy.array([star_values(row) for row in rows]),
        mappers=numpy.array([row["mapper"] for row in rows]),
        songs=numpy.array([row["song"] for row in rows]),
    )


def folds_of(charts):
    """No mapper and no song is on both sides of a split."""
    mappers = numpy.unique(charts.mappers)
    numpy.random.default_rng(7).shuffle(mappers)
    for held_out_mappers in numpy.array_split(mappers, FOLDS):
        held_out = numpy.isin(charts.mappers, held_out_mappers)
        shares_song = numpy.isin(charts.songs, charts.songs[held_out])
        yield ~held_out & ~shares_song, held_out


def scaling_of(features):
    low, high = numpy.quantile(features, [CLAMP_QUANTILE, 1 - CLAMP_QUANTILE], axis=0)
    clipped = numpy.clip(features, low, high)
    return Scaling(low, high, clipped.mean(axis=0), clipped.std(axis=0) + 1e-6)


def make_network(input_size, seed):
    torch.manual_seed(seed)
    return nn.Sequential(
        nn.Linear(input_size, HIDDEN_SIZE), nn.SiLU(),
        nn.Linear(HIDDEN_SIZE, HIDDEN_SIZE), nn.SiLU(),
        nn.Linear(HIDDEN_SIZE, 2),
    )


def star_loss(predicted, stars):
    known = ~torch.isnan(stars)
    errors = nn.functional.smooth_l1_loss(predicted, torch.nan_to_num(stars), reduction="none", beta=0.5)
    weights = known * torch.tensor([1.0, BEAT_LEADER_WEIGHT])
    return (errors * weights).sum() / weights.sum()


def train_network(inputs, stars, seed):
    network = make_network(inputs.shape[1], seed)
    optimizer = torch.optim.AdamW(network.parameters(), lr=3e-3, weight_decay=0.05)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, EPOCHS)
    inputs = torch.tensor(inputs, dtype=torch.float32)
    stars = torch.tensor(stars, dtype=torch.float32)
    for _ in range(EPOCHS):
        for batch in torch.randperm(len(inputs)).split(512):
            optimizer.zero_grad()
            star_loss(network(inputs[batch]), stars[batch]).backward()
            optimizer.step()
        schedule.step()
    return network


def train_ensemble(features, stars):
    scaling = scaling_of(features)
    inputs = scaling.apply(features)
    return scaling, [train_network(inputs, stars, seed) for seed in range(ENSEMBLE_SIZE)]


def ensemble_stars(ensemble, features):
    scaling, networks = ensemble
    inputs = torch.tensor(scaling.apply(features), dtype=torch.float32)
    with torch.no_grad():
        return torch.stack([network(inputs)[:, 0] for network in networks]).mean(0).numpy()


def least_squares(train_inputs, train_stars, test_inputs, penalty=1.0):
    scaling = scaling_of(train_inputs)
    known = ~numpy.isnan(train_stars)
    inputs = numpy.column_stack([scaling.apply(train_inputs[known]), numpy.ones(known.sum())])
    gram = inputs.T @ inputs + penalty * numpy.eye(inputs.shape[1])
    weights = numpy.linalg.solve(gram, inputs.T @ train_stars[known])
    return numpy.column_stack([scaling.apply(test_inputs), numpy.ones(len(test_inputs))]) @ weights


def ranks(values):
    _, inverse, counts = numpy.unique(values, return_inverse=True, return_counts=True)
    return (numpy.cumsum(counts) - (counts - 1) / 2)[inverse]


def describe(name, predicted, stars):
    errors = numpy.abs(predicted - stars)
    correlation = numpy.corrcoef(ranks(predicted), ranks(stars))[0, 1]
    root_mean_square = numpy.sqrt((errors**2).mean())
    print(
        f"{name:34} mean error {errors.mean():.3f}  rms {root_mean_square:.3f}  "
        f"95% below {numpy.quantile(errors, 0.95):.2f}  rank correlation {correlation:.4f}"
    )


def predictions_of(charts, extra, train, test):
    notes = charts.features[:, [charts.names.index("notesPerSecond")]]
    curved_notes = numpy.column_stack([notes, notes**2])
    stars = charts.stars
    found = {
        "notes per second": least_squares(curved_notes[train], stars[train, 0], curved_notes[test]),
        "linear, note features": least_squares(charts.features[train], stars[train, 0], charts.features[test]),
        "network, note features": ensemble_stars(train_ensemble(charts.features[train], stars[train]), charts.features[test]),
    }
    if extra is not None:
        both = numpy.column_stack([charts.features, extra])
        found["linear, extra features"] = least_squares(extra[train], stars[train, 0], extra[test], 30.0)
        found["network, extra features"] = ensemble_stars(train_ensemble(extra[train], stars[train]), extra[test])
        found["network, both"] = ensemble_stars(train_ensemble(both[train], stars[train]), both[test])
    return found


def compare(charts, extra):
    collected = {}
    for train, test in folds_of(charts):
        for name, predicted in predictions_of(charts, extra, train, test).items():
            collected.setdefault(name, numpy.full(len(charts.stars), numpy.nan))[test] = predicted
    stars = charts.stars[:, 0]
    known = ~numpy.isnan(stars)
    print(f"{known.sum()} charts with ScoreSaber stars, {len(stars)} in all, {FOLDS} folds")
    for name, predicted in collected.items():
        describe(name, predicted[known], stars[known])
    chosen = collected["network, note features"]
    for low, high in [(0, 3), (3, 6), (6, 9), (9, 12), (12, 20)]:
        inside = known & (stars >= low) & (stars < high)
        describe(f"  network, {low} to {high} stars ({inside.sum()})", chosen[inside], stars[inside])


def rounded(values):
    return [float(f"{value:.6g}") for value in numpy.asarray(values).ravel()]


def layers_of(network):
    linear = [layer for layer in network if isinstance(layer, nn.Linear)]
    return [
        {"weights": rounded(layer.weight.detach().numpy()), "biases": rounded(layer.bias.detach().numpy())}
        for layer in linear
    ]


def write_weights(charts, path, version):
    scaling, networks = train_ensemble(charts.features, charts.stars)
    content = {
        "version": version,
        "features": charts.names,
        "low": rounded(scaling.low),
        "high": rounded(scaling.high),
        "mean": rounded(scaling.mean),
        "deviation": rounded(scaling.deviation),
        "networks": [layers_of(network) for network in networks],
    }
    Path(path).write_text(json.dumps(content, separators=(",", ":")) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("features")
    parser.add_argument("--extra")
    parser.add_argument("--weights")
    parser.add_argument("--version", type=int, default=1)
    options = parser.parse_args()
    torch.set_num_threads(8)
    charts = read_charts(options.features)
    extra = None
    if options.extra:
        extra = numpy.load(options.extra)["values"]
    if options.weights:
        write_weights(charts, options.weights, options.version)
        return
    compare(charts, extra)


main()
