const fetchButton = document.getElementById('fetch-issue') as HTMLButtonElement;
const clearButton = document.getElementById('clear-output') as HTMLButtonElement;
const outputDiv = document.getElementById('output') as HTMLDivElement;
const repoInput = document.getElementById('repo-input') as HTMLInputElement;
const apiKeyInput = document.getElementById('api-key-input') as HTMLInputElement | null;
const clearApiKeyButton = document.getElementById('clear-api-key') as HTMLButtonElement | null;
const totalCount = document.getElementById('total-count') as HTMLSpanElement;
const prsCount = document.getElementById('prs-count') as HTMLSpanElement;
const issuesCount = document.getElementById('issues-count') as HTMLSpanElement;
const openIssuesCount = document.getElementById('open-issues-count') as HTMLSpanElement;
const staleCount = document.getElementById('stale-count') as HTMLSpanElement;
const unmergedCount = document.getElementById('unmerged-count') as HTMLSpanElement;
const testModeBtn = document.getElementById('test-mode') as HTMLButtonElement;
const buildStatus = document.getElementById('build-status') as HTMLSpanElement;
const buildTimeElement = document.getElementById('build-time') as HTMLSpanElement;
const fetchStatus = document.getElementById('fetch-status') as HTMLSpanElement;
const rateLimitStatus = document.getElementById('rate-limit-status') as HTMLSpanElement;

function setLoadingState(isLoading: boolean): void {
    const container = document.getElementById('button-container');
    if (isLoading) {
        container?.classList.add('disabled');
        repoInput.disabled = true;
    } else {
        container?.classList.remove('disabled');
        repoInput.disabled = false;
    }
}

function updateDiceButtonState(): void {
    const hasActiveToggle = appState.toggleStates.prs || appState.toggleStates.issues;
    const isLimited = appState.rateLimit.isLimited;
    const diceSpan = fetchButton.querySelector('.dice');

    if (diceSpan) {
        diceSpan.textContent = isLimited ? '⏳' : '🎲';
    }

    fetchButton.disabled = !hasActiveToggle || isLimited;
    fetchButton.style.opacity = (hasActiveToggle && !isLimited) ? '1' : '0.4';
    fetchButton.style.cursor = (hasActiveToggle && !isLimited) ? 'pointer' : 'not-allowed';

    if (isLimited) {
        fetchButton.setAttribute('title', 'Rate limited — waiting for timer to auto-resume');
    } else if (!hasActiveToggle) {
        fetchButton.setAttribute('title', 'Enable PRs or Issues first to roll');
    } else if (appState.testModeEnabled) {
        fetchButton.setAttribute('title', 'Test mode: Click to roll (fetches 1 page) | Shift+click to fetch next page');
    } else if (appState.isPartialFetch) {
        fetchButton.setAttribute('title', 'Click to roll from partial results (will resume fetching once rate limit resets)');
    } else {
        fetchButton.setAttribute('title', 'Click to roll a random open issue or PR');
    }
}

function updateToggleButtonVisual(type: ToggleType): void {
    const element = type === 'prs' ? prsCount : issuesCount;
    if (appState.toggleStates[type]) {
        element.classList.add('active');
        element.classList.remove('disabled');
    } else {
        element.classList.remove('active');
        element.classList.add('disabled');
    }
}

function updateStatusFields(issues: GitHubIssue[]): void {
    const total = issues.length;
    const allPrs = issues.filter(issue => issue.pull_request).length;
    const openUnmergedPrs = issues.filter(issue =>
        issue.pull_request && issue.pull_request?.merged_at === null && issue.state === 'open'
    ).length;
    const allIssues = issues.filter(issue => !issue.pull_request).length;
    const openIssues = issues.filter(issue => !issue.pull_request && issue.state === 'open').length;
    const staleIssues = issues.filter(issue =>
        !issue.pull_request &&
        issue.labels.some(label => label.name.toLowerCase() === 'stale')
    ).length;

    totalCount.textContent = `Total: ${total}`;
    prsCount.innerHTML = `${PR_ICON} PRs: ${allPrs}`;
    unmergedCount.textContent = `Open: ${openUnmergedPrs}`;
    issuesCount.innerHTML = `${ISSUE_ICON} Issues: ${allIssues}`;
    openIssuesCount.textContent = `Open: ${openIssues}`;
    staleCount.textContent = `Stale: ${staleIssues}`;

    updateDiceButtonState();

    if (staleIssues > 0) {
        const firstStaleIssueColor = issues.find(issue =>
            !issue.pull_request &&
            issue.labels.some(label => label.name.toLowerCase() === 'stale')
        )?.labels.find(label => label.name.toLowerCase() === 'stale')?.color;
        if (firstStaleIssueColor) {
            staleCount.style.color = `#${firstStaleIssueColor}`;
        }
        staleCount.style.display = 'block';
    } else {
        staleCount.style.display = 'none';
    }
}

function decodeHTMLEntities(text: string): string {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = text;
    return textarea.value;
}

function formatRelativeTime(pastTime: Date): { text: string; color: string } {
    const diffMs = new Date().getTime() - pastTime.getTime();
    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);

    let agoText = '';
    if (mins < 1) {
        const secs = Math.floor(diffMs / 1000);
        agoText = secs < 10 ? 'just now' : `${secs} sec${secs > 1 ? 's' : ''} ago`;
    } else if (mins < 60) {
        agoText = `${mins} min${mins > 1 ? 's' : ''} ago`;
    } else if (hours < 24) {
        agoText = `${hours} hour${hours > 1 ? 's' : ''} ago`;
    } else {
        agoText = `${days} day${days > 1 ? 's' : ''} ago`;
    }

    const color = mins < 5 ? '#4CAF50' : mins < 30 ? '#ff9800' : '#f44336';
    return { text: agoText, color };
}

function appendOutput(title: string, issueNumber?: number, url?: string, debug?: boolean): void {
    if (debug && !appState.optionKeyHeld) return;

    const newOutput = document.createElement('div');
    const prefix = issueNumber !== undefined ? `#${issueNumber} - ` : '';
    const fullText = prefix + decodeHTMLEntities(title);

    if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.style.color = 'inherit';
        link.style.textDecoration = 'none';
        link.textContent = fullText;
        newOutput.appendChild(link);
    } else {
        newOutput.textContent = fullText;
    }

    if (appState.entryCount % 2 === 1) {
        newOutput.style.backgroundColor = '#f9f9f9';
    }

    if (debug) {
        newOutput.style.color = 'red';
        newOutput.style.fontSize = '12px';
    }

    outputDiv.appendChild(newOutput);
    appState.entryCount++;
    outputDiv.scrollTop = outputDiv.scrollHeight;
}

function updateRateLimitDisplay(): void {
    if (!rateLimitStatus) return;
    const { remaining, limit, resetEpochSec, isLimited, pausedRepo } = appState.rateLimit;

    if (remaining === null && !isLimited) {
        rateLimitStatus.style.display = 'none';
        return;
    }

    rateLimitStatus.style.display = 'inline-block';

    if (isLimited && resetEpochSec) {
        const secondsLeft = Math.max(0, resetEpochSec - Math.floor(Date.now() / 1000));
        const mins = Math.floor(secondsLeft / 60);
        const secs = secondsLeft % 60;
        const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));
        const formatted = `${pad2(mins)}:${pad2(secs)}`;
        const resumeNote = pausedRepo ? ' (will auto-resume)' : '';
        rateLimitStatus.classList.add('rate-limited');
        rateLimitStatus.textContent = `⏳ Rate limit reset in ${formatted}${resumeNote}`;
        rateLimitStatus.setAttribute('title', `Resets at ${new Date(resetEpochSec * 1000).toLocaleTimeString()}`);
    } else {
        rateLimitStatus.classList.remove('rate-limited');
        const limitText = limit !== null ? `${remaining}/${limit}` : `${remaining}`;
        rateLimitStatus.textContent = `⚡ API: ${limitText}`;
        const resetTitle = resetEpochSec
            ? `Quota resets at ${new Date(resetEpochSec * 1000).toLocaleTimeString()}`
            : 'GitHub REST API remaining credits';
        rateLimitStatus.setAttribute('title', resetTitle);
    }
}

function updateBuildStatus(): void {
    appendOutput('Debug: updateBuildStatus called', undefined, undefined, true);
    const buildTimeStr = buildTimeElement?.getAttribute('data-build-time');
    if (!buildTimeStr) {
        buildStatus.textContent = '🔨 Build time unknown';
        return;
    }

    const buildTime = new Date(buildTimeStr);
    const { text, color } = formatRelativeTime(buildTime);

    buildStatus.setAttribute('title', `${buildTimeStr} -> processed`);
    buildStatus.textContent = `🔨 Built: ${text}`;
    buildStatus.style.color = color;
}

function updateFetchStatus(): void {
    if (!appState.lastFetchTime) {
        fetchStatus.textContent = '📥 Fetched: Not yet';
        return;
    }

    const { text, color } = formatRelativeTime(appState.lastFetchTime);
    const partialSuffix = appState.isPartialFetch ? ' (partial)' : '';
    fetchStatus.textContent = `📥 Fetched: ${text}${partialSuffix}`;
    fetchStatus.style.color = color;
}
