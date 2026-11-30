import React, { useEffect, useState, useLayoutEffect } from "react";
import { ActNote, LockNoteOption } from "../../../main/zodSchemas/schemas";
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
                className: "ActNotesSettingsLockButton--unlocked",
                disabled: false,
            };
        case "locked":
            return {
                label: "Do Not Update",
                title: "Notes will not update when the app is updated. Click to unlock.",
                className: "ActNotesSettingsLockButton--locked",
                disabled: false,
            };
        case "lockedCannotUnlock":
            return {
                label: "Cannot Update (Custom Notes)",
                title: "Custom act notes cannot be updated. Reset this note for updates.",
                className: "ActNotesSettingsLockButton--lockedCannotUnlock",
                disabled: true,
            };
    }
}

export function ActNotesSettingsComponent({
    onDirtyChange,
}: {
    onDirtyChange?: (isDirty: boolean) => void;
}) {
    const [selectedBuild, setSelectedBuild] = useState("");
    const [allBuildNames, setAllBuildNames] = useState<string[]>([]);
    const [addingBuild, setAddingBuild] = useState(false);
    const [newBuildName, setNewBuildName] = useState("");
    const [buildToCopyName, setBuildToCopyName] = useState<string>("");

    // savedActNotes = what is stored for the build, editableActNotes = what is on screen
    const [savedActNotes, setSavedActNotes] = useState<ActNote[]>([]);
    const [editableActNotes, setEditableActNotes] = useState<ActNote[]>([]);

    const isDirty = !isSameJson(savedActNotes, editableActNotes);

    useLayoutEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    // Page unmount = nothing unsaved left on this page
    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

    const setNotesFromResponse = (response: ActNotesSettingsDto) => {
        setSavedActNotes(response.allActNotes || []);
        setEditableActNotes(response.allActNotes || []);
    };

    // Load initial act names & notes from main
    useEffect(() => {
        window.electron.getActNotesSettingsState().then((response) => {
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
            window.electron.postBuildSelectedFromActNotes(value).then((response) => {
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
        window.electron.postAddNewBuildFromActNotes(newBuildName.trim()).then((response) => {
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
            window.electron.postDeleteBuildFromActNotes(selectedBuild).then((response) => {
                setSelectedBuild(response.buildName);
                setAllBuildNames(response.allBuildNames);
                setBuildToCopyName("");
                setNotesFromResponse(response);
            });
        }
    };

    const handleSaveActNotes = () => {
        const payload = {
            buildName: selectedBuild,
            allActNotes: editableActNotes,
        };
        // Save notes in main process and use returned state to refresh local state
        window.electron.saveActNotesForBuild(payload).then((response) => {
            setSavedActNotes(response.allActNotes || editableActNotes);
            setEditableActNotes(response.allActNotes || editableActNotes);
        });
    };

    const handleCopyActNotesFromBuild = () => {
        if (!buildToCopyName || buildToCopyName === selectedBuild) return;
        if (!confirmDiscardChanges(isDirty)) return;

        const payload = {
            buildName: selectedBuild,
            buildToCopyName: buildToCopyName
        };

        window.electron.postCopyActNotesFromBuild(payload).then((response) => {
            setNotesFromResponse(response);
        });
    };

    /** Handle resetting the notes for an Act */
    const handleResetAct = (actName: string) => {
        // Ask main process to reset this act to default, then update ONLY that act in local state
        // (the reset is saved immediately in main, so update the saved copy too)
        window.electron.postResetActNoteForAct(actName).then((defaultActNoteForAct) => {
            const withDefault = (notes: ActNote[]) => notes.map((actNote) =>
                actNote.actName === defaultActNoteForAct.actName ? defaultActNoteForAct : actNote);
            setEditableActNotes(withDefault);
            setSavedActNotes(withDefault);
        });
    };

    /** Handle changes to the lock option for an Act */
    const handleLockOptionChange = (actName: string, value: LockNoteOption) => {
        const newNotes = editableActNotes.map((actNote) => (actNote.actName !== actName
            ? actNote
            : {
                lockNoteOption: value,
                actName: actNote.actName,
                notes: actNote.notes
            }));

        setEditableActNotes(newNotes);
    };

    const handleLockToggle = (actName: string, lockNoteOption: LockNoteOption) => {
        if (lockNoteOption === "lockedCannotUnlock") return;
        const nextValue: LockNoteOption = lockNoteOption === "unlocked" ? "locked" : "unlocked";
        handleLockOptionChange(actName, nextValue);
    };

    /** Handle edits to Act Notes */
    const handleNoteChange = (actName: string, value: string) => {
        const newNotes = editableActNotes.map((actNote) => (actNote.actName !== actName
            ? actNote
            : {
                lockNoteOption: actNote.lockNoteOption,
                actName: actNote.actName,
                notes: value
            }));

        setEditableActNotes(newNotes);
    };

    const renderActNoteBlock = (actNote: ActNote) => {
        const lockButton = getLockButtonProps(actNote.lockNoteOption);
        return (
            <div key={actNote.actName} className="ActNotesSettingsBlock">
                <label>{actNote.actName}</label>
                <label>
                    <AutoResizeTextarea
                        value={actNote.notes ?? ""}
                        onChange={(e) => handleNoteChange(actNote.actName, e.target.value)}
                        className="ActNotesSettingsTextarea"
                    />
                </label>
                <button
                    type="button"
                    className={`ActNotesSettingsLockButton ${lockButton.className}`}
                    onClick={() => handleLockToggle(actNote.actName, actNote.lockNoteOption)}
                    title={lockButton.title}
                    disabled={lockButton.disabled}
                    aria-label={lockButton.label}
                >
                    {lockButton.label}
                </button>
                <button
                    className="ActNotesSettingsResetActButton"
                    onClick={() => handleResetAct(actNote.actName)}
                    title={`Reset notes for ${actNote.actName} to default`}
                >
                    Reset
                </button>
            </div>
        );
    };

    return (
        <div className="ActNotesSettingsComponent">
            <h3>Act Notes</h3>
            <p className="NotesFormattingHint">
                Formatting: start a line with <b># </b> for a heading or <b>! </b> for something
                important. Exits (Exit &gt; Zone, Waypoint &gt; Zone), rewards (2 Passive Points,
                10% Cold Res, Lvl 1 Support), what to kill (Kill Beira, red), OPTIONAL ZONE and [Optional] lines are
                highlighted automatically.
                Rewards you receive in game are struck through automatically (read from Client.txt).
            </p>

            {/* Row at the top for selecting/adding/deleting build */}
            <div className="ActNotesSettingsBuildRow">
                <label htmlFor="build-select">Select Build:</label>
                <select
                    id="build-select"
                    value={addingBuild ? "__add__" : selectedBuild}
                    onChange={handleBuildDropdownSelection}
                    className="ActNotesSettingsBuildSelect"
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
                        className="ActNotesSettingsDeleteBuildButton"
                        onClick={handleDeleteBuild}
                        title="Delete current build"
                    >
                        Delete Build
                    </button>
                )}
                {!addingBuild && isDirty && <span className="UnsavedChangesBadge">Unsaved changes</span>}
            </div>

            {/* Copy Act Notes From section */}
            {!addingBuild && (
                <div className="ActNotesSettingsCopyRow">
                    <button
                        className="ActNotesSettingsCopyButton"
                        onClick={handleCopyActNotesFromBuild}
                        disabled={!buildToCopyName || buildToCopyName === selectedBuild}
                        title="Copy act notes from another build"
                    >
                        Copy Act Notes From:
                    </button>
                    <select
                        className="ActNotesSettingsCopySelect"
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
                <div className="ActNotesSettingsAddBuildContainer">
                    <input
                        type="text"
                        value={newBuildName}
                        onChange={(e) => setNewBuildName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAddBuild()}
                        placeholder="Enter new build name"
                        className="ActNotesSettingsAddBuildInput"
                        autoFocus
                    />
                    <button
                        className="ActNotesSettingsAddBuildButton"
                        onClick={handleAddBuild}
                        disabled={
                            !newBuildName.trim() || allBuildNames.includes(newBuildName.trim())
                        }
                    >
                        Create
                    </button>
                    <button className="ActNotesSettingsAddBuildButton" onClick={handleCancelAddBuild}>
                        Cancel
                    </button>
                    <p className="NewBuildHint">
                        The new build starts empty: no gem setups and the default act/zone notes.
                    </p>
                </div>
            )}
            {/* List of text boxes to add Act Notes - hidden while creating a build so the old
                build's notes can't be mistaken for (or edited as) the new build's */}
            {!addingBuild && (
                <div className="ActNotesSettingsBlocksContainer">
                    {editableActNotes.map(renderActNoteBlock)}
                </div>
            )}

            {!addingBuild && (
                <div className="ActNotesSettingsBanner">
                    <button
                        className="ActNotesSettingsResetRewardsButton"
                        onClick={() => {
                            if (window.confirm("Un-tick every received reward for the current character?")) {
                                window.electron.postResetReceivedRewards();
                            }
                        }}
                        title="Rewards are ticked automatically from Client.txt ('You have received ...')"
                    >
                        Reset ticked rewards
                    </button>
                    <button className="ActNotesSettingsSaveButton" onClick={handleSaveActNotes}>
                        {isDirty ? "Save *" : "Save"}
                    </button>
                </div>
            )}
        </div>
    );
}
