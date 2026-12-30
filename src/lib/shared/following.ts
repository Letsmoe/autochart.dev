/** Following mappers and notifications, as pages and the server agree on them. */
import type { LevelCard } from './catalogue';
import type { ProfileBadge } from './profiles';

export const followLimit = 500;
/** Covers of one notification; the rest is only counted. */
export const notificationCovers = 6;

export interface FollowState {
	isFollowed: boolean;
	followerCount: number;
}

export interface Mapper {
	id: string;
	name: string;
	badge: ProfileBadge;
}

export type CoverLevel = Pick<LevelCard, 'id' | 'title' | 'coverAddress'>;

export interface FollowedMapper extends Mapper {
	levelCount: number;
	newestLevels: CoverLevel[];
}

interface NotificationBase {
	id: string;
	/** The newest first, up to `notificationCovers`. */
	levels: CoverLevel[];
	levelCount: number;
	isRead: boolean;
	date: string;
}

export interface NewLevelNotification extends NotificationBase {
	kind: 'newLevel';
	actor: Mapper;
}

/** From the site and its moderators to this account alone. */
export interface MessageNotification extends NotificationBase {
	kind: 'message';
	title?: string;
	text: string;
	/** On this site. */
	link?: { label: string; path: string };
}

export type NotificationEntry = NewLevelNotification | MessageNotification;

function counted(count: number, word: string): string {
	if (count === 1) return `1 ${word}`;
	return `${count.toLocaleString('en')} ${word}s`;
}

export function followerLabel(count: number): string {
	return counted(count, 'follower');
}

export function levelLabel(count: number): string {
	return counted(count, 'level');
}

export function publishedLabel(levelCount: number): string {
	if (levelCount === 1) return 'published a new level';
	return `published ${levelCount.toLocaleString('en')} new levels`;
}

/** The number on the bell; empty if there is nothing new. */
export function unreadBadge(count: number): string {
	if (count === 0) return '';
	if (count > 99) return '99+';
	return String(count);
}

export function bellLabel(unreadCount: number): string {
	if (unreadCount === 0) return 'Notifications';
	return `Notifications, ${unreadCount} unread`;
}
