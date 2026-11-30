import { useState } from 'react';
import { LayoutImagesComponent } from './LayoutImagesComponent';
import { ZoneNotesComponent } from './ZoneNotesComponent';

export function ZoneTrackerComponent(props: {
	zoneNotesActive: boolean;
	layoutImagesActive: boolean;
	zoneNotesOpacity?: number;
	zoneNotesFontSize?: number;
	layoutImagesOpacity?: number;
	actNotesCollapsed: boolean;
	toggleActNotesCollapsed: () => void;
}) {
	//TODO I don't think I use this shared zone code anymore
	const [sharedZoneCode, setSharedZoneCode] = useState('');

	const conditionalRenderZoneNotes = () => {
		if (props.zoneNotesActive) {
			return (
				<ZoneNotesComponent
					sharedZoneCode={sharedZoneCode}
					setSharedZoneCode={setSharedZoneCode}
					opacity={props.zoneNotesOpacity}
					fontSize={props.zoneNotesFontSize}
					actNotesCollapsed={props.actNotesCollapsed}
					toggleActNotesCollapsed={props.toggleActNotesCollapsed}
				/>
			);
		}
	};
	const conditionalRenderLayoutImages = () => {
		if (props.layoutImagesActive) {
			return <LayoutImagesComponent sharedZoneCode={sharedZoneCode} opacity={props.layoutImagesOpacity} />;
		}
	};
	return (
		<div className="ZoneTrackerContainer">
			{conditionalRenderZoneNotes()}
			{conditionalRenderLayoutImages()}
		</div>
	);
}
