import { browser } from '$app/environment';

export type SizePreset = 'small' | 'medium' | 'large';

export interface SizeConfig {
	slotSize: number;
	gridMinSize: number;
	fontSize: number;
	imgSize: number;
}

const sizeConfigs: Record<SizePreset, SizeConfig> = {
	small: { slotSize: 56, gridMinSize: 90, fontSize: 14, imgSize: 37 },
	medium: { slotSize: 80, gridMinSize: 120, fontSize: 16, imgSize: 53 },
	large: { slotSize: 104, gridMinSize: 150, fontSize: 20, imgSize: 69 }
};

const validSizes: SizePreset[] = ['small', 'medium', 'large'];

function loadSize(): SizePreset {
	if (!browser) return 'medium';
	const stored = localStorage.getItem('craftguide-size');
	if (stored && validSizes.includes(stored as SizePreset)) {
		return stored as SizePreset;
	}
	return 'medium';
}

let size = $state<SizePreset>(loadSize());

export function getSize(): SizePreset {
	return size;
}

export function setSize(s: SizePreset) {
	size = s;
	if (browser) localStorage.setItem('craftguide-size', s);
}

export function getSizeConfig(): SizeConfig {
	return sizeConfigs[size];
}
