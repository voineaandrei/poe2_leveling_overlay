import { useEffect, useState } from 'react';

// Is there a newer version on GitHub? Main checks on startup and every few hours and pushes the
// result here. One subscription for the whole app, shared by every component that asks.

let current: UpdateInfoDto | null = null;
const listeners = new Set<(info: UpdateInfoDto) => void>();
let subscribed = false;

function setCurrent(info: UpdateInfoDto) {
	current = info;
	listeners.forEach((listener) => listener(info));
}

function subscribeOnce() {
	if (subscribed) return;
	subscribed = true;
	window.electron.subscribeToUpdateInfo(setCurrent);
	window.electron.getUpdateInfo().then(setCurrent);
}

export function useUpdateInfo(): UpdateInfoDto | null {
	const [info, setInfo] = useState(current);
	useEffect(() => {
		subscribeOnce();
		listeners.add(setInfo);
		if (current) setInfo(current);
		return () => {
			listeners.delete(setInfo);
		};
	}, []);
	return info;
}

/** "Check for updates" button */
export async function checkForUpdatesNow() {
	setCurrent(await window.electron.postCheckForUpdates());
}
