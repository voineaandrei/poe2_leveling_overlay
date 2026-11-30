import { useCallback, useEffect, useState } from 'react';
import { Rnd } from 'react-rnd';
// Import missing components
import { GeneralSettingsComponent } from './GeneralSettingsComponent';
import { GemSettingsComponent } from './GemSettingsComponent';
import { AboutSettingsComponent } from './AboutSettingsComponent';
import { ActNotesSettingsComponent } from './ActNotesSettingsComponent';
import { ZoneNotesSettingsComponent } from './ZoneNotesSettingsComponent';
import { confirmDiscardChanges } from './unsavedChanges';
import { useUpdateInfo } from './useUpdateInfo';

type SettingsPage = 'General' | 'Gems' | 'Act Notes' | 'Zone Notes' | 'About';
const SETTINGS_PAGES: SettingsPage[] = ['General', 'Gems', 'Act Notes', 'Zone Notes', 'About'];

export function SettingsComponent({
	setFontSizeFunction,
	fontSize,
	overlayOpacity,
	setOverlayOpacityFunction,
	overlayFontSizes,
	setOverlayFontSizesFunction,
	hidden,
}: {
	setFontSizeFunction: (n: number) => void;
	fontSize: number;
	overlayOpacity: OverlayOpacityDto;
	setOverlayOpacityFunction: (o: OverlayOpacityDto) => void;
	overlayFontSizes: OverlayFontSizesDto;
	setOverlayFontSizesFunction: (s: OverlayFontSizesDto) => void;
	/** Settings stay mounted while closed so unsaved edits survive Ctrl+Alt+S */
	hidden: boolean;
}) {
	const [activePage, setActivePage] = useState<SettingsPage>('General');

	// The active page reports whether it has unsaved edits; switching page unmounts it, which
	// used to silently throw those edits away.
	const [pageIsDirty, setPageIsDirty] = useState(false);
	const handleDirtyChange = useCallback((isDirty: boolean) => setPageIsDirty(isDirty), []);

	const changePage = (page: SettingsPage) => {
		if (page === activePage) return;
		if (!confirmDiscardChanges(pageIsDirty)) return;
		setPageIsDirty(false);
		setActivePage(page);
	};
	const updateInfo = useUpdateInfo();
	const [isHovered, setIsHovered] = useState(false);
	const [moveMode, setMoveMode] = useState(false);

	// Setting up the draggable/resizable state
	const [rndState, setRndState] = useState({
		x: 0,
		y: 0,
		height: '200',
		width: '400',
	});

	// Get initial state for settings window position
	useEffect(() => {
		window.electron.getSettingsOverlayPositionSettings()
			.then((settingsOverlayPositionSettings: any) => {
				setRndState({
					x: settingsOverlayPositionSettings.x,
					y: settingsOverlayPositionSettings.y,
					height: settingsOverlayPositionSettings.height,
					width: settingsOverlayPositionSettings.width,
				});
			});
	}, []);

	const handleDrag = (e: any, d: any) => {
		// Send new settings to client to be saved
		window.electron.saveSettingsOverlayPositionSettings({
			...rndState,
			x: d.x,
			y: d.y,
		});

		setRndState({
			...rndState,
			x: d.x,
			y: d.y,
		});
	};

	// @ts-ignore
	const handleResize = (e, direction, ref, delta, position) => {
		// Send new settings to client to be saved
		window.electron.saveSettingsOverlayPositionSettings({
			...position,
			height: ref.style.height,
			width: ref.style.width,
		});

		setRndState({
			...position,
			height: ref.style.height,
			width: ref.style.width,
		});
	};

	return (
		<Rnd
			size={{ width: rndState.width, height: rndState.height }}
			position={{ x: rndState.x, y: rndState.y }}
			onDragStop={(e, d) => handleDrag(e, d)}
			onResizeStop={(e, direction, ref, delta, position) =>
				handleResize(e, direction, ref, delta, position)
			}
			style={{ backgroundColor: 'rgba(50, 50, 50, 0.7)', display: hidden ? 'none' : undefined }}
			bounds="parent"
			disableDragging={!moveMode}
			enableResizing={moveMode}
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => setIsHovered(false)}
			resizeHandleComponent={
				moveMode
					? {
						bottomRight: (
							<div className="RndResizeCircleHandle"></div>
						),
					}
					: {}
			}
		>
			{/* Move/Resize button just to the right */}
			{isHovered && !moveMode && (
				<div className="TrackerMoveResizeButtonContainer">
					<button onClick={() => setMoveMode(true)}>Move/Resize</button>
				</div>
			)}
			{moveMode && (
				<div className="TrackerMoveResizeButtonContainer">
					<button onClick={() => setMoveMode(false)}>Done</button>
				</div>
			)}
			<div className="SettingsOverlay">
				{/* Banner */}
				<div className="SettingsBanner">
					<span className="SettingsBannerTitle">
						Settings - Path of Levelling 2
						{/* New version on GitHub - details and the update button are on the About page */}
						{updateInfo?.latestVersion && (
							<button
								className="UpdateBadge"
								title="A new version is available - see About"
								onClick={() => changePage('About')}
							>
								{updateInfo.readyToInstall
									? `Update v${updateInfo.latestVersion} ready`
									: `New version v${updateInfo.latestVersion}`}
							</button>
						)}
					</span>
					{/* Hidden Move Button */}
					{isHovered && !moveMode && (
						<div className="SettingsMenu">
							<button onClick={() => setMoveMode(true)}>Move/Resize</button>
						</div>
					)}
					{moveMode && (
						<div className="SettingsMenu">
							<button onClick={() => setMoveMode(false)}>Done</button>
						</div>
					)}
				</div>
				{/* Sidebar*/}
				<div className="SettingsSidebar">
					{SETTINGS_PAGES.map((page) => (
						<button
							key={page}
							className={`SidebarTab${activePage === page ? ' Active' : ''}`}
							onClick={() => changePage(page)}
						>
							<h3>{page}</h3>
						</button>
					))}
				</div>
				{/* Main Content */}
				<div className="SettingsPageContent">
					{activePage === 'General' && <GeneralSettingsComponent
						fontSize={fontSize}
						setFontSizeFunction={setFontSizeFunction}
						overlayOpacity={overlayOpacity}
						setOverlayOpacityFunction={setOverlayOpacityFunction}
						overlayFontSizes={overlayFontSizes}
						setOverlayFontSizesFunction={setOverlayFontSizesFunction}
						onDirtyChange={handleDirtyChange} />}
					{activePage === 'Gems' && <GemSettingsComponent onDirtyChange={handleDirtyChange} />}
					{activePage === 'Act Notes' && <ActNotesSettingsComponent onDirtyChange={handleDirtyChange} />}
					{activePage === 'Zone Notes' && <ZoneNotesSettingsComponent onDirtyChange={handleDirtyChange} />}
					{activePage === 'About' && <AboutSettingsComponent />}
				</div>
			</div>
		</Rnd>
	);
}