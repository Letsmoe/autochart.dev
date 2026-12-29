/** The two sabers of the preview, in the design the level recommends. */
import type { SaberChoice } from '#lib/elements/levelData.ts';
import { loadOwnSaber, loadSaber } from '#lib/sabers/library.ts';
import type { SaberMesh } from '#lib/sabers/model.ts';
import { usualSaber } from '#lib/sabers/ownSabers.ts';
import { SaberModel } from './models/saberModel';
import { type SaberMovement, SaberPath, type Swing } from './saberMotion';
import { hands, type Hand } from './timeline';

const usualChoice: SaberChoice = { source: 'own', id: usualSaber };

async function meshFor(choice: SaberChoice): Promise<SaberMesh> {
	try {
		return await loadSaber(choice);
	} catch {
		// Its maker may have deleted it since the level was made
		return loadOwnSaber(usualSaber);
	}
}

export class SaberPair {
	private readonly models: Record<Hand, SaberModel> = {
		left: new SaberModel('left'),
		right: new SaberModel('right')
	};
	private shown = '';
	/** Done once the chosen design is in place. */
	loading: Promise<void> = Promise.resolve();

	get objects() {
		return hands.map((hand) => this.models[hand].object);
	}

	/** `onload` is told whenever there is more to see. */
	choose(recommended: SaberChoice | undefined, onload: () => void): void {
		let choice = usualChoice;
		if (recommended !== undefined) {
			choice = recommended;
		}
		const name = `${choice.source} ${choice.id}`;
		if (name === this.shown) {
			return;
		}
		this.shown = name;
		this.loading = meshFor(choice).then((mesh) => {
			if (name !== this.shown) {
				return;
			}
			hands.forEach((hand) => this.models[hand].setDesign(mesh, onload));
			onload();
		});
	}

	setColors(colors: Record<Hand, string>): void {
		this.models.left.setColors(colors.left, colors.right);
		this.models.right.setColors(colors.right, colors.left);
	}

	/** Both hands' at once, as either moves with regard to the other. */
	setSwings({ left, right }: Record<Hand, Swing[]>): void {
		this.models.left.path = new SaberPath(left, right, 'left');
		this.models.right.path = new SaberPath(right, left, 'right');
	}

	setMovements(movements: Record<Hand, SaberMovement>): void {
		hands.forEach((hand) => (this.models[hand].path = movements[hand]));
	}

	pose(seconds: number): void {
		hands.forEach((hand) => this.models[hand].pose(seconds));
	}

	dispose(): void {
		this.shown = '';
		hands.forEach((hand) => this.models[hand].dispose());
	}
}
