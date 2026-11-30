import React, { useEffect, useState, useLayoutEffect } from "react";
import { LockNoteOption, ZoneNote } from "../../../main/zodSchemas/schemas";
import { AutoResizeTextarea } from "./AutoResizeTextarea";
import { confirmDiscardChanges, isSameJson } from "./unsavedChanges";

function getLockButtonProps(lockNoteOption: LockNoteOption): {
    label: string;
    title: string;
    className: string;
    disabled: boolean;
} {
    switch (lockNoteOption) {
        case "unlocked":
            return {
                label: "Automatically Update",
                title: "Notes will update when the app is updated. Click to lock.",
                className: "ZoneNotesSettingsLockButton--unlocked",
                disabled: false,
            };
        case "locked":
            return {
                label: "Do Not Update",
                title: "Notes will not update when the app is updated. Click to unlock.",
                className: "ZoneNotesSettingsLockButton--locked",
                disabled: false,
            };
        case "lockedCannotUnlock":
            return {
                label: "Cannot Update (Custom Notes)",
                title: "Custom zone notes cannot be updated. Reset this note for updates.",
                className: "ZoneNotesSettingsLockButton--lockedCannotUnlock",
                disabled: true,
            };
    }
}

export function ZoneNotesSettingsComponent({
    onDirtyChange,
}: {
    onDirtyChange?: (isDirty: boolean) => void;
}) {
    const [selectedBuild, setSelectedBuild] = useState("");
    const [allBuildNames, setAllBuildNames] = useState<string[]>([]);
    const [addingBuild, setAddingBuild] = useState(false);
    const [newBuildName, setNewBuildName] = useState("");
    const [buildToCopyName, setBuildToCopyName] = useState<string>("");

    // savedZoneNotes = what is stored for the build, editableZoneNotes = what is on screen
    const [savedZoneNotes, setSavedZoneNotes] = useState<ZoneNote[]>([]);
    const [editableZoneNotes, setEditableZoneNotes] = useState<ZoneNote[]>([]);

    const isDirty = !isSameJson(savedZoneNotes, editableZoneNotes);

    useLayoutEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    // Page unmount = nothing unsaved left on this page
    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

    const setNotesFromResponse = (response: ZoneNotesSettingsDto) => {
        setSavedZoneNotes(response.allZoneNotes || []);
        setEditableZoneNotes(response.allZoneNotes || []);
    };

    // Load initial zone names & notes from main
    useEffect(() => {
        window.electron.getZoneNotesSettingsState().then((response) => {
            if (!response.allBuildNames.includes(response.buildName)) {
                response.buildName = "Default";
            }

            setSelectedBuild(response.buildName);
            setAllBuildNames(response.allBuildNames);

            setNotesFromResponse(response);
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
            setBuildToCopyName("");
            // Post the change to main process and get back the new build selected
            window.electron.postBuildSelectedFromZoneNotes(value).then((response) => {
                setSelectedBuild(response.buildName);
                setAllBuildNames(response.allBuildNames);

                setNotesFromResponse(response);
            });
        }
    };

    const handleCancelAddBuild = () => {
        setAddingBuild(false);
        setNewBuildName("");
    };

    const handleAddBuild = () => {
        if (!newBuildName.trim() || allBuildNames.includes(newBuildName.trim())) return;
        window.electron.postAddNewBuildFromZoneNotes(newBuildName.trim()).then((response) => {
            setSelectedBuild(response.buildName);
            setAllBuildNames(response.allBuildNames);
            setAddingBuild(false);
            setNewBuildName("");
            setBuildToCopyName("");

            setNotesFromResponse(response);
        });
    };

    const handleDeleteBuild = () => {
        if (
            selectedBuild &&
            window.confirm(`Are you sure you want to delete build "${selectedBuild}"?`)
        ) {
            window.electron.postDeleteBuildFromZoneNotes(selectedBuild).then((response) => {
                setSelectedBuild(response.buildName);
                setAllBuildNames(response.allBuildNames);
                setBuildToCopyName("");
                setNotesFromResponse(response);
            });
        }
    };

    const handleSaveZoneNotes = () => {
        const payload = {
            buildName: selectedBuild,
            allZoneNotes: editableZoneNotes,
        };

        // Save notes in main process and use returned state to refresh local state
        window.electron.saveZoneNotesForBuild(payload).then((response) => {
            setNotesFromResponse(response);
        });
    };

    const handleCopyZoneNotesFromBuild = () => {
        if (!buildToCopyName || buildToCopyName === selectedBuild) return;
        if (!confirmDiscardChanges(isDirty)) return;

        const payload = {
            buildName: selectedBuild,
            buildToCopyName: buildToCopyName
        };

        window.electron.postCopyZoneNotesFromBuild(payload).then((response) => {
            setNotesFromResponse(response);
        });
    };

    /** Handle resetting the notes for an Zone */
    const handleResetZone = (zoneCode: string) => {
        // Ask main process to reset this zone to default, then update ONLY that zone in local state
        // (the reset is saved immediately in main, so update the saved copy too)
        window.electron.postResetZoneNoteForZone(zoneCode).then((defaultZoneNoteForZone) => {
            const withDefault = (notes: ZoneNote[]) => notes.map((zoneNote) =>
                zoneNote.zoneCode === defaultZoneNoteForZone.zoneCode ? defaultZoneNoteForZone : zoneNote);
            setEditableZoneNotes(withDefault);
            setSavedZoneNotes(withDefault);
        });
    };

    /** Handle changes to the lock option for a Zone */
    const handleLockOptionChange = (zoneCode: string, value: LockNoteOption) => {
        const newNotes = editableZoneNotes.map((zoneNote) => (zoneNote.zoneCode !== zoneCode
            ? zoneNote
            : {
                lockNoteOption: value,
                zoneName: zoneNote.zoneName,
                zoneCode: zoneNote.zoneCode,
                notes: zoneNote.notes
            }));

        setEditableZoneNotes(newNotes);
    };

    const handleLockToggle = (zoneCode: string, lockNoteOption: LockNoteOption) => {
        if (lockNoteOption === "lockedCannotUnlock") return;
        const nextValue: LockNoteOption = lockNoteOption === "unlocked" ? "locked" : "unlocked";
        handleLockOptionChange(zoneCode, nextValue);
    };

    /** Handle edits to Zone Notes */
    const handleNoteChange = (zoneCode: string, value: string) => {
        // Replace the newly edited note in the current set of Zone Notes
        const newNotes = editableZoneNotes.map((zoneNote) => (zoneNote.zoneCode !== zoneCode
            ? zoneNote
            : {
                lockNoteOption: zoneNote.lockNoteOption,
                zoneName: zoneNote.zoneName,
                zoneCode: zoneNote.zoneCode,
                notes: value
            }));

        setEditableZoneNotes(newNotes);
    };


    const renderZoneNoteBlock = (zoneNote: ZoneNote) => {
        const lockButton = getLockButtonProps(zoneNote.lockNoteOption);
        return (
            <div key={zoneNote.zoneCode} className="ZoneNotesSettingsBlock">
                <label>{zoneNote.zoneName}</label>
                <label>
                    <AutoResizeTextarea
                        value={zoneNote.notes ?? ""}
                        onChange={(e) => handleNoteChange(zoneNote.zoneCode, e.target.value)}
                        className="ZoneNotesSettingsTextarea"
                    />
                </label>
                <button
                    type="button"
                    className={`ZoneNotesSettingsLockButton ${lockButton.className}`}
                    onClick={() => handleLockToggle(zoneNote.zoneCode, zoneNote.lockNoteOption)}
                    title={lockButton.title}
                    disabled={lockButton.disabled}
                    aria-label={lockButton.label}
                >
                    {lockButton.label}
                </button>
                <button
                    className="ZoneNotesSettingsResetZoneButton"
                    onClick={() => handleResetZone(zoneNote.zoneCode)}
                    title={`Reset notes for ${zoneNote.zoneCode} to default`}
                >
                    Reset
                </button>
            </div>
        );
    };

    return (
        <div className="ZoneNotesSettingsComponent">
            <h3>Zone Notes</h3>
            <p className="NotesFormattingHint">
                Formatting: start a line with <b># </b> for a heading or <b>! </b> for something
                important. Exits (Exit &gt; Zone, Waypoint &gt; Zone), rewards (2 Passive Points,
                10% Cold Res, Lvl 1 Support), what to kill (Kill Beira, red), OPTIONAL ZONE and [Optional] lines are
                highlighted automatically.
            </p>

            {/* Row at the top for selecting/adding/deleting build */}
            <div className="ZoneNotesSettingsBuildRow">
                <label htmlFor="build-select">Select Build:</label>
                <select
                    id="build-select"
                    value={addingBuild ? "__add__" : selectedBuild}
                    onChange={handleBuildDropdownSelection}
                    className="ZoneNotesSettingsBuildSelect"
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
                        className="ZoneNotesSettingsDeleteBuildButton"
                        onClick={handleDeleteBuild}
                        title="Delete current build"
                    >
                        Delete Build
                    </button>
                )}
                {!addingBuild && isDirty && <span className="UnsavedChangesBadge">Unsaved changes</span>}
            </div>

            {/* Copy Zone Notes From section */}
            {!addingBuild && (
                <div className="ZoneNotesSettingsCopyRow">
                    <button
                        className="ZoneNotesSettingsCopyButton"
                        onClick={handleCopyZoneNotesFromBuild}
                        disabled={!buildToCopyName || buildToCopyName === selectedBuild}
                        title="Copy zone notes from another build"
                    >
                        Copy Zone Notes From:
                    </button>
                    <select
                        className="ZoneNotesSettingsCopySelect"
                        value={buildToCopyName}
                        onChange={e => setBuildToCopyName(e.target.value)}
                    >
                        <option value="">Select build...</option>
                        {allBuildNames
                            .filter(name => name !== selectedBuild)
                            .map(name => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                    </select>
                </div>
            )}

            {/* Add Build section */}
            {addingBuild && (
                <div className="ZoneNotesSettingsAddBuildContainer">
                    <input
                        type="text"
                        value={newBuildName}
                        onChange={(e) => setNewBuildName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddBuild()}
                        placeholder="Enter new build name"
                        className="ZoneNotesSettingsAddBuildInput"
                        autoFocus
                    />
                    <button
                        className="ZoneNotesSettingsAddBuildButton"
                        onClick={handleAddBuild}
                        disabled={
                            !newBuildName.trim() || allBuildNames.includes(newBuildName.trim())
                        }
                    >
                        Create
                    </button>
                    <button className="ZoneNotesSettingsAddBuildButton" onClick={handleCancelAddBuild}>
                        Cancel
                    </button>
                    <p className="NewBuildHint">
                        The new build starts empty: no gem setups and the default act/zone notes.
                    </p>
                </div>
            )}
            {/* List of text boxes to add Zone Notes - hidden while creating a build so the old
                build's notes can't be mistaken for (or edited as) the new build's */}
            {!addingBuild && (
                <div className="ZoneNotesSettingsBlocksContainer">
                    {editableZoneNotes.map(renderZoneNoteBlock)}
                </div>
            )}

            {!addingBuild && (
                <div className="ZoneNotesSettingsBanner">
                    <button className="ZoneNotesSettingsSaveButton" onClick={handleSaveZoneNotes}>
                        {isDirty ? "Save *" : "Save"}
                    </button>
                </div>
            )}
        </div>
    );
}