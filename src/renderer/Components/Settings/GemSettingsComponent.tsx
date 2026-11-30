import React, { useState, useEffect, useLayoutEffect } from "react";
import { GemSetup } from "../../../main/zodSchemas/schemas";
import { AutoResizeTextarea } from "./AutoResizeTextarea";
import { confirmDiscardChanges, isSameJson, trimTrailingEmptyLines } from "./unsavedChanges";

const cloneGemSetups = (setups: GemSetup[]): GemSetup[] =>
	setups.map((setup) => ({
		...setup,
		gemLinks: [...setup.gemLinks],
		gemSources: [...(setup.gemSources ?? [])],
	}));

export function GemSettingsComponent({
	onDirtyChange,
}: {
	onDirtyChange?: (isDirty: boolean) => void;
}) {
	const [selectedBuild, setSelectedBuild] = useState("");
	const [allBuildNames, setAllBuildNames] = useState<string[]>([]);
	const [addingBuild, setAddingBuild] = useState(false);
	const [newBuildName, setNewBuildName] = useState("");

	// savedGemSetups = what is stored for the build, editableGemSetups = what is on screen
	const [savedGemSetups, setSavedGemSetups] = useState<GemSetup[]>([]);
	const [editableGemSetups, setEditableGemSetups] = useState<GemSetup[]>([]);

	const isDirty = !isSameJson(savedGemSetups, editableGemSetups);

	useLayoutEffect(() => {
		onDirtyChange?.(isDirty);
	}, [isDirty, onDirtyChange]);

	// Page unmount = nothing unsaved left on this page
	useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

	const applyResponse = (response: GemSettingsDto) => {
		setSelectedBuild(response.buildName);
		setAllBuildNames(response.allBuildNames);
		setSavedGemSetups(cloneGemSetups(response.allGemSetups));
		setEditableGemSetups(cloneGemSetups(response.allGemSetups));
	};

	// Get initial state for gem dropdown
	useEffect(() => {
		window.electron.getGemSettingsState().then((response) => {
			if (!response.allBuildNames.includes(response.buildName)) {
				response.buildName = "Default";
			}
			applyResponse(response);
		});
	}, []);

	const handleBuildDropdownSelection = (event: React.ChangeEvent<HTMLSelectElement>) => {
		const value = event.target.value;
		if (value === "__add__") {
			// Creating a build switches to it, so unsaved edits on this build would be lost
			if (!confirmDiscardChanges(isDirty)) return;
			setAddingBuild(true);
			setNewBuildName("");
		} else {
			if (!addingBuild && !confirmDiscardChanges(isDirty)) return;
			setAddingBuild(false);
			// Post the change to main process and get back the new build selected
			window.electron.postBuildSelected(value).then(applyResponse);
		}
	};

	const handleCancelAddBuild = () => {
		setAddingBuild(false);
		setNewBuildName("");
	};

	const handleAddBuild = () => {
		if (!newBuildName.trim() || allBuildNames.includes(newBuildName.trim())) return;
		window.electron.postAddNewBuild(newBuildName.trim()).then((response) => {
			applyResponse(response);
			setAddingBuild(false);
			setNewBuildName("");
		});
	};

	// Save handler for the banner button
	const handleSaveBuild = () => {
		const request = {
			buildName: selectedBuild,
			allGemSetups: editableGemSetups.map((setup) => ({
				...setup,
				gemLinks: trimTrailingEmptyLines(setup.gemLinks),
			})),
		};

		// Send updated gem setups and reload
		window.electron.saveGemSetupsForBuild(request).then(applyResponse);
	};

	const handleDeleteBuild = () => {
		if (
			selectedBuild &&
			window.confirm(`Are you sure you want to delete build "${selectedBuild}"?`)
		) {
			window.electron.postDeleteBuild(selectedBuild).then(applyResponse);
		}
	};

	// Handle edits to level
	const handleLevelChange = (index: number, value: number) => {
		const newSetups = editableGemSetups.map((setup, i) =>
			i === index ? { ...setup, level: value } : setup
		);
		setEditableGemSetups(newSetups);
	};

	// Handle edits to gemLinks
	const handleGemLinksChange = (index: number, value: string) => {
		const linksArray = value.split("\n");
		const newSetups = editableGemSetups.map((setup, i) =>
			i === index ? { ...setup, gemLinks: linksArray } : setup
		);
		setEditableGemSetups(newSetups);
	};

	return (
		<div className="GemSettingsComponent">
			<h3>Gems Settings</h3>
			<div className="GemSettingsBuildRow">
				<label htmlFor="build-select">Select Build:</label>
				<select
					id="build-select"
					value={addingBuild ? "__add__" : selectedBuild}
					onChange={handleBuildDropdownSelection}
					className="GemSettingsBuildSelect"
				>
					{allBuildNames.map((buildName) => (
						<option key={buildName} value={buildName}>
							{buildName}
						</option>
					))}
					<option value="__add__">Add build...</option>
				</select>
				{!addingBuild && (
					<button
						className="GemSettingsDeleteBuildButton"
						onClick={handleDeleteBuild}
						title="Delete current build"
					>
						Delete Build
					</button>
				)}
				{!addingBuild && isDirty && <span className="UnsavedChangesBadge">Unsaved changes</span>}
			</div>
			{addingBuild && (
				<div className="GemSettingsAddBuildContainer">
					<input
						type="text"
						value={newBuildName}
						onChange={(e) => setNewBuildName(e.target.value)}
						onKeyDown={(e) => e.key === "Enter" && handleAddBuild()}
						placeholder="Enter new build name"
						className="GemSettingsAddBuildInput"
						autoFocus
					/>
					<button
						className="GemSettingsAddBuildButton"
						onClick={handleAddBuild}
						disabled={
							!newBuildName.trim() || allBuildNames.includes(newBuildName.trim())
						}
					>
						Create
					</button>
					<button className="GemSettingsAddBuildButton" onClick={handleCancelAddBuild}>
						Cancel
					</button>
					<p className="NewBuildHint">
						The new build starts empty: no gem setups and the default act/zone notes.
					</p>
				</div>
			)}
			{/* Hide the editor while creating a build so the old build's setups can't be
			    mistaken for (or edited as) the new build's */}
			{!addingBuild && (
				<div className="GemSettingsBlocksContainer">
					{editableGemSetups.map((setup, idx) => (
						<div key={idx} className="GemSettingsBlock">
							<label>
								Level:&nbsp;
								<input
									type="number"
									value={setup.level}
									onChange={(e) => handleLevelChange(idx, Number(e.target.value))}
									className="GemSettingsLevelInput"
								/>
							</label>
							<label>
								<AutoResizeTextarea
									value={setup.gemLinks.join("\n")}
									onChange={(e) => handleGemLinksChange(idx, e.target.value)}
									className="GemSettingsLinksTextarea"
								/>
							</label>
							<button
								className="GemSettingsRemoveBlockButton"
								onClick={() => {
									setEditableGemSetups(editableGemSetups.filter((_, i) => i !== idx));
								}}
								title="Remove block"
							>
								&times;
							</button>
						</div>
					))}
					<button
						className="GemSettingsAddBlockButton"
						onClick={() => {
							const lastLevel =
								editableGemSetups.length > 0
									? editableGemSetups[editableGemSetups.length - 1].level
									: 0;
							setEditableGemSetups([
								...editableGemSetups,
								{ level: lastLevel + 1, gemLinks: [], gemSources: [] },
							]);
						}}
					>
						+ Add Gem Setup
					</button>
				</div>
			)}
			{!addingBuild && (
				<div className="GemSettingsBanner">
					<button className="GemSettingsSaveButton" onClick={handleSaveBuild}>
						{isDirty ? "Save *" : "Save"}
					</button>
				</div>
			)}
		</div>
	);
}
