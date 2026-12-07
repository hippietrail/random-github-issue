function handleToggleClick(type: ToggleType): void {
    const oldValue = appState.toggleStates[type];
    appState.toggleStates[type] = !appState.toggleStates[type];
    const newValue = appState.toggleStates[type];

    appendOutput(`Toggle ${type}: ${oldValue} -> ${newValue}`, undefined, undefined, true);
    updateToggleButtonVisual(type);
    updateDiceButtonState();
}

async function handleFetchClick(): Promise<void> {
    const repo = repoInput.value.trim();
    if (!repo) {
        appendOutput('Please enter a repository name.', undefined, undefined);
        return;
    }

    saveToRepoHistory(repo);
    fetchButton.classList.add('spin');

    if (appState.shiftKeyHeld) {
        if (!appState.testModeEnabled) {
            appendOutput('⚠️ Shift+click only works in test mode', undefined, undefined);
            fetchButton.classList.remove('spin');
            return;
        }

        const pageToFetch = appState.currentPageFetched + 1;
        appendOutput('Shift+click: Fetching additional page...', undefined, undefined);
        fetchButton.classList.add('fetching');
        fetchButton.disabled = true;

        try {
            await fetchGitHubIssues(repo, true);
            appendOutput(`✅ Fetched page ${pageToFetch} - Total issues: ${appState.allIssuesGlobal.length}`, undefined, undefined);
        } catch (error) {
            appendOutput(`Error fetching additional page: ${error}`, undefined, undefined);
        } finally {
            fetchButton.classList.remove('fetching', 'spin');
            updateDiceButtonState();
        }
    } else {
        await getRandomIssue(repo);
    }
}

function handleClearClick(): void {
    outputDiv.innerHTML = '';
}

function handleTestModeToggle(): void {
    appState.testModeEnabled = !appState.testModeEnabled;
    testModeBtn.classList.toggle('active', appState.testModeEnabled);

    const tooltip = appState.testModeEnabled
        ? 'Test mode ON - Shift+click to fetch more pages incrementally'
        : 'Test mode OFF - Full pagination (all pages)';
    testModeBtn.setAttribute('title', tooltip);

    appendOutput(
        `Test mode ${appState.testModeEnabled ? 'enabled' : 'disabled'} - ${appState.testModeEnabled ? 'shift+click for incremental fetching' : 'full pagination'}`,
        undefined,
        undefined,
        true
    );

    if (appState.allIssuesGlobal.length > 0 || appState.isPartialFetch) {
        appState.allIssuesGlobal = [];
        appState.currentPageFetched = 0;
        appState.isPartialFetch = false;
        appState.nextPageUrl = null;
        appendOutput('Cache cleared.', undefined, undefined, true);
    }
    updateDiceButtonState();
}

function initialize(): void {
    appendOutput('Script loaded successfully!', undefined, undefined, false);

    if (testModeBtn) {
        testModeBtn.addEventListener('click', handleTestModeToggle);
        testModeBtn.setAttribute('title', 'Test mode OFF - Full pagination (all pages)');
    }

    updateBuildStatus();
    updateFetchStatus();
    setInterval(() => {
        updateBuildStatus();
        updateFetchStatus();
    }, 30000);

    if (fetchButton && outputDiv && repoInput) {
        fetchButton.addEventListener('click', handleFetchClick);
    }

    if (clearButton && outputDiv) {
        clearButton.addEventListener('click', handleClearClick);
    }

    const toggleTypes: ToggleType[] = ['prs', 'issues'];
    for (const type of toggleTypes) {
        const element = type === 'prs' ? prsCount : issuesCount;
        element?.addEventListener('click', () => handleToggleClick(type));
        updateToggleButtonVisual(type);
    }
    updateDiceButtonState();

    const handleKeyEvent = (e: KeyboardEvent, isPressed: boolean) => {
        if (e.key === 'Alt' || e.key === 'Option') appState.optionKeyHeld = isPressed;
        if (e.key === 'Shift') appState.shiftKeyHeld = isPressed;
    };
    window.addEventListener('keydown', (e) => handleKeyEvent(e, true));
    window.addEventListener('keyup', (e) => handleKeyEvent(e, false));

    repoInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleFetchClick();
    });

    // TODO(auth): Wire up compact lock toggle / popover input when auth UI is added.
    if (apiKeyInput) {
        const savedApiKey = loadApiKey();
        if (savedApiKey) apiKeyInput.value = savedApiKey;
        apiKeyInput.addEventListener('input', () => saveApiKey(apiKeyInput.value));
    }

    if (clearApiKeyButton) {
        clearApiKeyButton.addEventListener('click', () => {
            if (apiKeyInput) apiKeyInput.value = '';
            saveApiKey('');
        });
    }

    const savedHistory: string[] = JSON.parse(storage.get(REPO_HISTORY_KEY) || '[]');
    updateRepoHistory(savedHistory);
}

initialize();
