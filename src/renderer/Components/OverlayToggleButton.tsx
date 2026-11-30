import { useEffect, useState } from 'react';
import { Rnd } from 'react-rnd';

/**
 * Small always-visible button that hides/shows the whole overlay.
 *
 * The overlay window is normally click-through, so while the mouse is over this button we ask
 * main to make the window clickable, and hand clicks back to the game when the mouse leaves.
 * While settings are open the button can be dragged by its grip to a new position.
 */
export function OverlayToggleButton({
	overlayHidden,
	settingsActive,
	setOverlayHidden,
}: {
	overlayHidden: boolean;
	settingsActive: boolean;
	setOverlayHidden: (hidden: boolean) => void;
}) {
	const [position, setPosition] = useState({ x: 545, y: 4 });

	useEffect(() => {
		window.electron.getOverlayToggleButtonPosition().then(setPosition);
	}, []);

	const handleDragStop = (_e: unknown, d: { x: number; y: number }) => {
		const newPosition = { x: d.x, y: d.y };
		setPosition(newPosition);
		window.electron.saveOverlayToggleButtonPosition(newPosition);
	};

	const handleClick = () => {
		window.electron.postToggleOverlayHidden().then(setOverlayHidden);
	};

	return (
		<Rnd
			position={position}
			onDragStop={handleDragStop}
			enableResizing={false}
			disableDragging={!settingsActive}
			dragHandleClassName="OverlayToggleGrip"
			bounds="window"
			style={{ zIndex: 1000 }}
			onMouseEnter={() => window.electron.setMouseInteractive(true)}
			onMouseLeave={() => window.electron.setMouseInteractive(false)}
		>
			<div className={`OverlayToggle${overlayHidden ? ' OverlayToggle--hidden' : ''}`}>
				{settingsActive && (
					<span className="OverlayToggleGrip" title="Drag to move this button">
						⠿
					</span>
				)}
				<button
					className="OverlayToggleButton"
					onClick={handleClick}
					title={overlayHidden ? 'Show the whole overlay' : 'Hide the whole overlay'}
				>
					{overlayHidden ? 'Show overlay' : 'Hide overlay'}
				</button>
			</div>
		</Rnd>
	);
}
