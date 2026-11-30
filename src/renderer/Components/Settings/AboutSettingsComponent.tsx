import { useState } from 'react';
import { checkForUpdatesNow, useUpdateInfo } from './useUpdateInfo';

const SOURCE_URL = 'https://github.com/voineaandrei/poe2_leveling_overlay';

/** What the update check found, and what the user can do about it */
function UpdateStatus({ update }: { update: UpdateInfoDto }) {
	if (!update.canCheck) return <p>Update checks only run in the built app.</p>;
	if (update.checking) return <p>Checking for updates...</p>;

	if (update.latestVersion) {
		if (update.readyToInstall) {
			return (
				<p className="UpdateAvailable">
					Version {update.latestVersion} is downloaded.{' '}
					<button onClick={() => window.electron.postInstallUpdate()}>Restart to update</button>
				</p>
			);
		}
		if (update.isPortable) {
			return (
				<p className="UpdateAvailable">
					Version {update.latestVersion} is available. The portable exe can't update itself:{' '}
					<a href={update.releaseUrl}>download it here</a>
				</p>
			);
		}
		return (
			<p className="UpdateAvailable">
				Version {update.latestVersion} is downloading. It installs when you close the app.
			</p>
		);
	}

	if (update.error) return <p className="UpdateError">{update.error}</p>;
	return <p>You have the latest version.</p>;
}

export function AboutSettingsComponent() {
	const update = useUpdateInfo();
	const [clicked, setClicked] = useState(false);

	return (
		<div className="AboutSettingsWrapper">
			<h3>About</h3>
			<p>Version {update?.currentVersion ?? '...'}</p>
			{update && <UpdateStatus update={update} />}
			{update?.canCheck && (
				<p>
					<button
						disabled={update.checking}
						onClick={() => {
							setClicked(true);
							void checkForUpdatesNow();
						}}
					>
						{clicked && !update.checking ? 'Check again' : 'Check for updates'}
					</button>
				</p>
			)}
			<p>Source code available <a href={SOURCE_URL}>here</a></p>
		</div>
	);
}
