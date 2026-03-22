import { browser } from '$app/environment';

export type Edition = 'java' | 'bedrock' | 'both';

let edition = $state<Edition>(
	browser ? (localStorage.getItem('mc-edition') as Edition) || 'both' : 'both'
);

export function getEdition(): Edition {
	return edition;
}

export function setEdition(e: Edition) {
	edition = e;
	if (browser) localStorage.setItem('mc-edition', e);
}

export function filterByEdition<T extends { editions: string[] }>(items: T[]): T[] {
	if (edition === 'both') return items;
	return items.filter((item) => item.editions.includes(edition));
}
