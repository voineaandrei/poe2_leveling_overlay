import { app, net } from "electron";
import electronUpdater, { type AppUpdater } from "electron-updater";
import log from "electron-log";
import fs from "fs";
import path from "path";

// Finds out whether a newer version was released on GitHub (the repo under "publish" in
// package.json) and tells the overlay, so it can show it in the settings and the tray menu.
//
//   Installed version: electron-updater downloads the update in the background; it is installed
//                      when the app closes, or straight away with "Restart to update".
//   Portable exe:      can't update itself - only the newest version number is looked up, and the
//                      user gets a link to the release page to download it.
//   Dev (npm run dev): never checks.

/** Look again every few hours, for people who keep the overlay open all day */
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

function getAutoUpdater(): AppUpdater {
	// Destructuring because of the CommonJS module of 'electron-updater', see
	// https://github.com/electron-userland/electron-builder/issues/7976
	const { autoUpdater } = electronUpdater;
	return autoUpdater;
}

/** "0.1.47" > "0.1.46"? (a leading "v" and anything after "-" are ignored) */
export function isNewerVersion(version: string, than: string): boolean {
	const parse = (v: string) =>
		v.replace(/^v/i, "").split("-")[0].split(".").map((n) => parseInt(n, 10) || 0);
	const a = parse(version);
	const b = parse(than);
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
	}
	return false;
}

/** owner/repo the releases come from: the "publish" settings that also go into the build */
function readPublishRepo(): { owner: string; repo: string } | undefined {
	try {
		const pkg = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), "package.json"), "utf8"));
		const publish = Array.isArray(pkg.publish) ? pkg.publish[0] : pkg.publish;
		if (publish?.owner && publish?.repo) return { owner: publish.owner, repo: publish.repo };
	} catch (e) {
		log.warn("UpdateService: could not read the publish settings from package.json", e);
	}
	return undefined;
}

export class UpdateService {
	private readonly repo = readPublishRepo();
	/** electron-builder sets this for the portable exe */
	private readonly isPortable = !!process.env.PORTABLE_EXECUTABLE_DIR;
	private latestVersion: string | null = null;
	private readyToInstall = false;
	private checking = false;
	private lastError = "";
	private listeners: ((info: UpdateInfoDto) => void)[] = [];
	private started = false;

	/** Called whenever something about the update changed */
	onChange(listener: (info: UpdateInfoDto) => void) {
		this.listeners.push(listener);
	}

	getUpdateInfo(): UpdateInfoDto {
		const releasesPage = this.repo
			? `https://github.com/${this.repo.owner}/${this.repo.repo}/releases`
			: "";
		return {
			currentVersion: app.getVersion(),
			latestVersion: this.latestVersion,
			releaseUrl:
				releasesPage && this.latestVersion
					? `${releasesPage}/tag/v${this.latestVersion}`
					: releasesPage ? `${releasesPage}/latest` : "",
			readyToInstall: this.readyToInstall,
			isPortable: this.isPortable,
			canCheck: this.canCheck(),
			checking: this.checking,
			error: this.lastError,
		};
	}

	private canCheck(): boolean {
		return app.isPackaged && !!this.repo;
	}

	/** First check on startup, then every few hours */
	start() {
		if (this.started || !this.canCheck()) return;
		this.started = true;

		if (!this.isPortable) {
			const updater = getAutoUpdater();
			updater.logger = log;
			updater.autoDownload = true;
			updater.autoInstallOnAppQuit = true;
			updater.on("update-available", (info) => {
				log.info("UpdateService: update available", info.version);
				this.setLatest(info.version);
			});
			updater.on("update-downloaded", (info) => {
				log.info("UpdateService: update downloaded", info.version);
				this.latestVersion = info.version;
				this.readyToInstall = true;
				this.emit();
			});
		}

		void this.check();
		setInterval(() => void this.check(), CHECK_EVERY_MS);
	}

	/** Looks for a newer release now (also the "Check for updates" button) */
	async check(): Promise<UpdateInfoDto> {
		if (!this.canCheck() || this.checking) return this.getUpdateInfo();
		this.checking = true;
		this.lastError = "";
		this.emit();
		try {
			if (this.isPortable) await this.checkGithubLatest();
			else await getAutoUpdater().checkForUpdates();
		} catch (e) {
			log.warn("UpdateService: update check failed", e);
			this.lastError = "Could not check for updates (no internet?)";
		} finally {
			this.checking = false;
			this.emit();
		}
		return this.getUpdateInfo();
	}

	/** Closes the app and installs the downloaded update (installed version only) */
	installNow() {
		if (!this.readyToInstall || this.isPortable) return;
		// isSilent = no installer window; isForceRunAfter = start the overlay again once installed
		log.info(`UpdateService: restarting to install ${this.latestVersion}`);
		getAutoUpdater().quitAndInstall(true, true);
	}

	/** Portable exe: just read the newest release's version from the GitHub API */
	private async checkGithubLatest() {
		if (!this.repo) return;
		const url = `https://api.github.com/repos/${this.repo.owner}/${this.repo.repo}/releases/latest`;
		const response = await net.fetch(url, { headers: { Accept: "application/vnd.github+json" } });
		if (response.status === 404) return; // no release published yet
		if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
		const release = (await response.json()) as { tag_name?: string };
		if (release.tag_name) this.setLatest(release.tag_name.replace(/^v/i, ""));
	}

	private setLatest(version: string) {
		if (!isNewerVersion(version, app.getVersion())) {
			log.info(`UpdateService: up to date (${app.getVersion()}, latest release ${version})`);
			return;
		}
		log.info(`UpdateService: newer version ${version} available (running ${app.getVersion()})`);
		this.latestVersion = version;
		this.emit();
	}

	private emit() {
		const info = this.getUpdateInfo();
		for (const listener of this.listeners) listener(info);
	}
}

/** One for the whole app (not per game profile) */
export const updateService = new UpdateService();
