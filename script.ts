const REPO_HISTORY_KEY = 'githubRandomIssueRepos';
const MAX_HISTORY = 5;
const API_KEY_KEY = 'githubRandomIssueApiKey';

const PR_ICON = "⚒️";//`<svg data-component="Octicon" aria-hidden="true" focusable="false" class="octicon octicon-git-pull-request" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" display="inline-block" overflow="visible" style="vertical-align:text-bottom"><path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"></path></svg>`;
const ISSUE_ICON = "⚠️";//`<svg data-component="Octicon" aria-hidden="true" focusable="false" class="octicon octicon-issue-opened" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" display="inline-block" overflow="visible" style="vertical-align:text-bottom"><path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"></path><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"></path></svg>`;
// Build timestamp - update this when compiling: new Date().toISOString()
const BUILD_TIME = '2026-05-27T06:06:06.000Z';

interface GitHubIssue {
    state: string;
    number: number;
    title: string;
    html_url: string;
    labels: Array<{
        name: string;
        color?: string;
        [key: string]: any;
    }>;
    pull_request?: {
        url: string;
        html_url?: string;
        merged_at?: string | null;
    };
    merged?: boolean | null;
    merged_at?: string | null;
    mergeable?: boolean;
}

const fetchButton = document.getElementById('fetch-issue') as HTMLButtonElement;
const clearButton = document.getElementById('clear-output') as HTMLButtonElement;
const outputDiv = document.getElementById('output') as HTMLDivElement;
const repoInput = document.getElementById('repo-input') as HTMLInputElement;
const apiKeyInput = document.getElementById('api-key-input') as HTMLInputElement;
const clearApiKeyButton = document.getElementById('clear-api-key') as HTMLButtonElement;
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

let entryCount = 0; // Counter to track the number of entries
let prevIssue = -1;
let optionKeyHeld = false;
let shiftKeyHeld = false;
let allIssuesGlobal: GitHubIssue[] = [];
const toggleStates = {
    prs: false,
    issues: false
};
let testModeEnabled = false;
let lastFetchTime: Date | null = null;
let currentPageFetched = 0; // Track how many pages have been fetched in test mode

function setLoadingState(isLoading: boolean) {
    const container = document.getElementById('button-container');
    const repoInput = document.getElementById('repo-input') as HTMLInputElement;
    
    if (isLoading) {
        container?.classList.add('disabled');
        repoInput.disabled = true;
    } else {
        container?.classList.remove('disabled');
        repoInput.disabled = false;
    }
}

function updateDiceButtonState() {
    const hasActiveToggle = toggleStates.prs || toggleStates.issues;
    fetchButton.disabled = !hasActiveToggle;
    fetchButton.style.opacity = hasActiveToggle ? '1' : '0.4';
    fetchButton.style.cursor = hasActiveToggle ? 'pointer' : 'not-allowed';
}

function handleToggleClick(type: 'prs' | 'issues') {
    const oldValue = toggleStates[type];
    toggleStates[type] = !toggleStates[type];
    const newValue = toggleStates[type];
    
    appendOutput(`Toggle ${type}: ${oldValue} -> ${newValue}`, undefined, undefined, true);
    updateToggleButtonVisual(type);
    updateDiceButtonState();
}

function updateToggleButtonVisual(type: 'prs' | 'issues') {
    const element = type === 'prs' ? prsCount : issuesCount;
    if (toggleStates[type]) {
        element.classList.add('active');
        element.classList.remove('disabled');
    } else {
        element.classList.remove('active');
        element.classList.add('disabled');
    }
}

function updateStatusFields(issues: GitHubIssue[]) {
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

function appendOutput(title: string, issueNumber?: number, url?: string, debug?: boolean) {
    const newOutput = document.createElement('div');
    newOutput.textContent = title;
    const link = document.createElement('a');
    
    if (url) {
        link.href = url;
        link.target = '_blank';
        link.style.color = 'inherit';
        link.style.textDecoration = 'none';
    }
    
    const prefix = issueNumber !== undefined ? `#${issueNumber} - ` : '';
    const fullText = prefix + title;
    
    if (url) {
        link.textContent = fullText;
        newOutput.innerHTML = '';
        newOutput.appendChild(link);
    }
    
    if (debug) {
        newOutput.style.color = '#888';
        newOutput.style.fontSize = '12px';
    }
    
    // Alternate background colour for every second entry
    if (entryCount % 2 === 1) {
        newOutput.style.backgroundColor = '#f9f9f9'; // Light grey for even entries
    }
    
    // Only show debug messages if Option key is held down
    if (debug && !optionKeyHeld) return;
    
    // Show debug messages in red
    if (debug) {
        newOutput.style.color = 'red';
    }
    
    outputDiv.appendChild(newOutput);
    entryCount++; // Increment the counter

    // Scroll the output to the bottom
    outputDiv.scrollTop = outputDiv.scrollHeight;
}

async function fetchGitHubIssues(repo: string, fetchMore: boolean = false): Promise<GitHubIssue[]> {
    appendOutput('fetchGitHubIssues()', undefined, undefined, true)
    
    if (fetchMore && !testModeEnabled) {
        appendOutput('⚠️ Shift+click only works in test mode', undefined, undefined);
        return allIssuesGlobal;
    }
    
    if (allIssuesGlobal.length > 0 && !fetchMore) {
        appendOutput('Using cached issues.', undefined, undefined, true);
        return allIssuesGlobal;
    }

    if (fetchMore) {
        const nextPage = currentPageFetched + 1;
        appendOutput(`Fetching additional page ${nextPage}...`, undefined, undefined);
    } else {
        appendOutput('Fetching issues...', undefined, undefined, true);
    }
    
    let url = new URL('https://api.github.com');
    url.pathname = `/repos/${repo}/issues`;
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(currentPageFetched + 1));
    url.searchParams.set('state', 'all'); // open, closed, or all

    let allIssues = fetchMore ? allIssuesGlobal : [];
    let currentPage = currentPageFetched + 1;
    const pageBeingFetched = currentPage; // Track this for consistent reporting

    // In test mode, fetch only one page at a time for incremental fetching
    // For initial fetch: fetch 1 page. For shift+click: fetch 1 more page.
    const maxPages = testModeEnabled ? currentPageFetched + 1 : Number.POSITIVE_INFINITY;

    while (currentPage <= maxPages) {
        appendOutput(`Fetching page ${currentPage}...`, undefined, undefined, true);
        
        // Add API key to headers if provided
        const headers: Record<string, string> = {};
        const apiKey = localStorage.getItem(API_KEY_KEY);
        if (apiKey) {
            headers['Authorization'] = `token ${apiKey}`;
            appendOutput('Using API token for authentication', undefined, undefined, true);
        }
        
        const response = await fetch(url, { headers });
        if (!response.ok) {
            // Check for rate limit error
            if (response.status === 403) {
                const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
                const rateLimitReset = response.headers.get('X-RateLimit-Reset');
                const resetTime = rateLimitReset ? new Date(parseInt(rateLimitReset) * 1000).toLocaleTimeString() : 'unknown';
                
                appendOutput(`⚠️ API rate limit reached!`, undefined, undefined);
                appendOutput(`Rate limit remaining: ${rateLimitRemaining || '0'}`, undefined, undefined);
                appendOutput(`Rate limit resets at: ${resetTime}`, undefined, undefined);
                appendOutput(`Continuing with ${allIssues.length} issues already fetched...`, undefined, undefined);
                
                // Continue with partial results instead of throwing error
                break;
            }
            throw new Error(`Failed to fetch issues (page ${currentPage}): ${response.statusText}`);
        }

        const issues = await response.json() as GitHubIssue[];
        appendOutput(`Fetched page ${currentPage}, ${issues.length} more issues...`, undefined, undefined, true);
        allIssues = [...allIssues, ...issues];
        updateStatusFields(allIssues);

        const linkHeader = response.headers.get('Link');
        const nextLink = linkHeader?.match(/<(.*)>; rel="next"/)?.[1];
        
        if (!nextLink) {
            break;
        }

        appendOutput(`Next link: ${nextLink}...`, undefined, undefined, true);

        url = new URL(nextLink);
        currentPage++;
    }

    allIssuesGlobal = allIssues;
    
    // Update page tracking - always track the last page we fetched
    currentPageFetched = currentPage;
    
    // Update last fetch time
    lastFetchTime = new Date();
    updateFetchStatus();

    return allIssues;
}

async function getRandomIssue(repo: string): Promise<void> {
    if (!repo.includes('/')) {
        appendOutput('Invalid repository format. Use "owner/repo".', undefined, undefined);
        return;
    }

    setLoadingState(true);
    fetchButton.disabled = true;

    try {
        const allIssues = await fetchGitHubIssues(repo);
        
        // Build the pool based on toggle states
        let candidatePool: GitHubIssue[] = [];
        
        if (toggleStates.prs) {
            appendOutput(`Debug: Processing PR toggle...`, undefined, undefined, true);
            const allPrs = allIssues.filter(issue => issue.pull_request);
            const mergedPrs = allPrs.filter(issue => issue.pull_request?.merged_at !== null);
            const openUnmergedPrs = allPrs.filter(issue => 
                issue.pull_request && issue.pull_request?.merged_at === null && issue.state === 'open'
            );
            const closedUnmergedPrs = allPrs.filter(issue => 
                issue.pull_request?.merged_at === null && issue.state === 'closed' && issue.mergeable !== false
            );
            appendOutput(`Debug: Found ${allPrs.length} total PRs: ${mergedPrs.length} merged, ${openUnmergedPrs.length} open unmerged, ${closedUnmergedPrs.length} closed unmerged`, undefined, undefined, true);
            
            // Show all PRs in debug
            appendOutput(`Debug: All PRs:`, undefined, undefined, true);
            allPrs.forEach((pr: GitHubIssue) => {
                const isMerged = pr.pull_request?.merged_at !== null;
                const status = isMerged ? 'merged' : 'unmerged';
                const labels = pr.labels.map((l: any) => l.name).join(', ') || 'none';
                // appendOutput(`  🛠️ #${pr.number} [${pr.state}, ${status}] merged_at=${pr.pull_request?.merged_at}`, undefined, undefined, true);
                appendOutput(`  ${PR_ICON} #${pr.number} [${pr.state}, ${status}] merged_at=${pr.pull_request?.merged_at}`, undefined, undefined, true);
            });
            
            appendOutput(`Filtering: Found ${openUnmergedPrs.length} open unmerged PRs (excluding ${closedUnmergedPrs.length} closed unmerged)`, undefined, undefined, true);
            
            if (openUnmergedPrs.length > 0) {
                openUnmergedPrs.forEach((pr: GitHubIssue) => {
                    const labels = pr.labels.map((l: any) => l.name).join(', ') || 'none';
                    // appendOutput(`  🛠️ #${pr.number} [${pr.state}] ${labels}`, undefined, undefined, true);
                    appendOutput(`  ${PR_ICON} #${pr.number} [${pr.state}] ${labels}`, undefined, undefined, true);
                });
            } else {
                appendOutput(`  ℹ️ No open unmerged PRs available - all PRs are merged or closed`, undefined, undefined, true);
            }
            candidatePool = [...candidatePool, ...openUnmergedPrs];
            appendOutput(`Debug: Candidate pool size after PRs: ${candidatePool.length}`, undefined, undefined, true);
        }
        
        if (toggleStates.issues) {
            appendOutput(`Debug: Processing Issues toggle...`, undefined, undefined, true);
            const allIssuesOnly = allIssues.filter(issue => !issue.pull_request);
            const openIssues = allIssuesOnly.filter(issue => issue.state === 'open');
            const closedIssues = allIssuesOnly.filter(issue => issue.state === 'closed');
            appendOutput(`Debug: Found ${allIssuesOnly.length} total issues: ${openIssues.length} open, ${closedIssues.length} closed`, undefined, undefined, true);
            
            // Show all issues in debug
            appendOutput(`Debug: All Issues:`, undefined, undefined, true);
            allIssuesOnly.forEach(issue => {
                const labels = issue.labels.map(l => l.name).join(', ') || 'none';
                appendOutput(`  ⚠️ #${issue.number} [${issue.state}] ${labels}`, undefined, undefined, true);
            });
            
            appendOutput(`Filtering: Found ${openIssues.length} open issues`, undefined, undefined, true);
            
            if (openIssues.length > 0) {
                openIssues.forEach(issue => {
                    const labels = issue.labels.map(l => l.name).join(', ') || 'none';
                    appendOutput(`  ⚠️ #${issue.number} [${issue.state}] ${labels}`, undefined, undefined, true);
                });
            } else {
                appendOutput(`  ℹ️ All issues are closed - no selectable issues available`, undefined, undefined, true);
            }
            candidatePool = [...candidatePool, ...openIssues];
            appendOutput(`Debug: Candidate pool size after Issues: ${candidatePool.length}`, undefined, undefined, true);
        }
        
        appendOutput(`Debug: Final candidate pool size: ${candidatePool.length}`, undefined, undefined, true);
        if (candidatePool.length === 0) {
            appendOutput('No items found for selected type(s).', undefined, undefined);
            if (optionKeyHeld) {
                appendOutput(`Debug: PRs toggle: ${toggleStates.prs}, Issues toggle: ${toggleStates.issues}`, undefined, undefined, true);
                appendOutput('Debug: Make sure at least one toggle button is active (green)', undefined, undefined, true);
            }
        } else {
            // Try three times in case we chose the same issue twice in a row
            for (let i = 0; i < 3; i++) {
                const randomItem = candidatePool[Math.floor(Math.random() * candidatePool.length)];
                if (randomItem.number !== prevIssue) {
                    const emoji = randomItem.pull_request ? '🛠️' : '⚠️';
                    // const emoji = randomItem.pull_request ? PR_ICON : ISSUE_ICON;
                    const titleWithEmoji = `${emoji} ${randomItem.title}`;
                    appendOutput(titleWithEmoji, randomItem.number, randomItem.html_url);
                    prevIssue = randomItem.number;
                    break;
                }
            }
        }
    } catch (error) {
        if (error instanceof Error) {
            appendOutput(`Error fetching issues: ${error.message}`, undefined, undefined);
        } else {
            appendOutput('Unknown error occurred.', undefined, undefined);
        }
    } finally {
        setLoadingState(false);
        fetchButton.disabled = false;

        // Wait for the animation to finish before removing the spin class
        setTimeout(() => {
            fetchButton.classList.remove('spin'); // Remove spin class to stop spinning
        }, 1000); // Match this duration to the CSS animation duration (1s)
    }
}

function handleFetchClick() {
    const repo = repoInput.value.trim();
    if (repo) {
        saveToRepoHistory(repo);
        fetchButton.classList.add('spin');
        
        // Check if shift+click for incremental fetching
        if (shiftKeyHeld) {
            if (testModeEnabled) {
                const pageToFetch = currentPageFetched + 1;
                appendOutput('Shift+click: Fetching additional page...', undefined, undefined);
                fetchButton.classList.add('fetching');
                fetchButton.disabled = true;
                fetchGitHubIssues(repo, true).then(() => {
                    appendOutput(`✅ Fetched page ${pageToFetch} - Total issues: ${allIssuesGlobal.length}`, undefined, undefined);
                    fetchButton.classList.remove('fetching');
                    fetchButton.classList.remove('spin');
                    fetchButton.disabled = false;
                }).catch(error => {
                    appendOutput(`Error fetching additional page: ${error}`, undefined, undefined);
                    fetchButton.classList.remove('fetching');
                    fetchButton.classList.remove('spin');
                    fetchButton.disabled = false;
                });
            } else {
                appendOutput('⚠️ Shift+click only works in test mode', undefined, undefined);
            }
        } else {
            getRandomIssue(repo);
        }
    } else {
        appendOutput('Please enter a repository name.', undefined, undefined);
    }
}

function handleClearClick() {
    outputDiv.innerHTML = '';
}

function saveToRepoHistory(repo: string) {
    let history = JSON.parse(localStorage.getItem(REPO_HISTORY_KEY) || '[]');
    // Remove if exists and add to beginning
    history = [repo, ...history.filter((r: string) => r !== repo)].slice(0, MAX_HISTORY);
    localStorage.setItem(REPO_HISTORY_KEY, JSON.stringify(history));
    updateRepoHistory(history);
}

function updateRepoHistory(history: string[]) {
    const datalist = document.getElementById('repo-history');
    if (datalist) {
        datalist.innerHTML = history
            .map(repo => `<option value="${repo}">${repo}</option>`)
            .join('');
    }
}

function saveApiKey(apiKey: string) {
    if (apiKey) {
        localStorage.setItem(API_KEY_KEY, apiKey);
        appendOutput('API token saved (stored locally)', undefined, undefined, true);
    } else {
        localStorage.removeItem(API_KEY_KEY);
        appendOutput('API token cleared', undefined, undefined, true);
    }
}

function loadApiKey(): string | null {
    return localStorage.getItem(API_KEY_KEY);
}

function updateBuildStatus() {
    appendOutput('Debug: updateBuildStatus called', undefined, undefined, true);
    const buildTimeStr = buildTimeElement?.getAttribute('data-build-time');
    if (!buildTimeStr) {
        buildStatus.textContent = '🔨 Build time unknown';
        return;
    }
    
    const buildTime = new Date(buildTimeStr); // Parse UTC timestamp
    const now = new Date();
    const nowUTC = new Date(now.toISOString()); // Convert current time to UTC
    const diffMs = nowUTC.getTime() - buildTime.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    // Add tooltip with build math
    const buildMath = `${buildTimeStr} -> ${diffMs}ms -> ${diffMins}min -> ${diffHours}hr -> ${diffDays}day`;
    buildStatus.setAttribute('title', buildMath);
    console.log(`Build math: ${buildMath}`);
    
    let agoText = '';
    if (diffMins < 1) {
        const diffSecs = Math.floor(diffMs / 1000);
        if (diffSecs < 10) {
            agoText = 'just now';
        } else {
            agoText = `${diffSecs} sec${diffSecs > 1 ? 's' : ''} ago`;
        }
    } else if (diffMins < 60) {
        agoText = `${diffMins} min${diffMins > 1 ? 's' : ''} ago`;
    } else if (diffHours < 24) {
        agoText = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    } else {
        agoText = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    }
    
    buildStatus.textContent = `🔨 Built: ${agoText}`;
    buildStatus.style.color = diffMins < 5 ? '#4CAF50' : diffMins < 30 ? '#ff9800' : '#f44336';
}

function updateFetchStatus() {
    if (!lastFetchTime) {
        fetchStatus.textContent = '📥 Fetched: Not yet';
        return;
    }
    
    const now = new Date();
    const diffMs = now.getTime() - lastFetchTime.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    let agoText = '';
    if (diffMins < 1) {
        const diffSecs = Math.floor(diffMs / 1000);
        if (diffSecs < 10) {
            agoText = 'just now';
        } else {
            agoText = `${diffSecs} sec${diffSecs > 1 ? 's' : ''} ago`;
        }
    } else if (diffMins < 60) {
        agoText = `${diffMins} min${diffMins > 1 ? 's' : ''} ago`;
    } else if (diffHours < 24) {
        agoText = `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    } else {
        agoText = `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    }
    
    fetchStatus.textContent = `📥 Fetched: ${agoText}`;
    fetchStatus.style.color = diffMins < 5 ? '#4CAF50' : diffMins < 30 ? '#ff9800' : '#f44336';
}

function handleTestModeToggle() {
    testModeEnabled = !testModeEnabled;
    testModeBtn.classList.toggle('active', testModeEnabled);
    
    // Update tooltip
    const tooltip = testModeEnabled ? 
        'Test mode ON - Shift+click to fetch more pages incrementally' :
        'Test mode OFF - Full pagination (all pages)';
    testModeBtn.setAttribute('title', tooltip);
    
    appendOutput(`Test mode ${testModeEnabled ? 'enabled' : 'disabled'} - ${testModeEnabled ? 'shift+click for incremental fetching' : 'full pagination'}`, undefined, undefined, true);
    
    // Clear cache and reset page counter when toggling test mode
    if (allIssuesGlobal.length > 0) {
        allIssuesGlobal = [];
        currentPageFetched = 0;
        appendOutput('Cache cleared.', undefined, undefined, true);
    }
}

function initialize() {
    // Test if script is loading
    appendOutput('Script loaded successfully!', undefined, undefined, false);
    
    // Add test mode button event listener
    if (testModeBtn) {
        testModeBtn.addEventListener('click', handleTestModeToggle);
        // Initialize tooltip
        testModeBtn.setAttribute('title', 'Test mode OFF - Full pagination (all pages)');
    }

    // Update build status on load
    updateBuildStatus();
    
    // Update fetch status on load
    updateFetchStatus();
    
    // Update statuses every 30 seconds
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

    // Add toggle button event listeners
    if (prsCount) {
        prsCount.addEventListener('click', () => handleToggleClick('prs'));
    }
    if (issuesCount) {
        issuesCount.addEventListener('click', () => handleToggleClick('issues'));
    }

    // Initialize toggle button visual states
    updateToggleButtonVisual('prs');
    updateToggleButtonVisual('issues');
    updateDiceButtonState();

    // Option key listeners
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Alt' || e.key === 'Option') {
            optionKeyHeld = true;
        }
        if (e.key === 'Shift') {
            shiftKeyHeld = true;
        }
    });

    window.addEventListener('keyup', (e) => {
        if (e.key === 'Alt' || e.key === 'Option') {
            optionKeyHeld = false;
        }
        if (e.key === 'Shift') {
            shiftKeyHeld = false;
        }
    });

    repoInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            handleFetchClick();
        }
    });

    // API key input event listeners
    if (apiKeyInput) {
        // Load saved API key
        const savedApiKey = loadApiKey();
        if (savedApiKey) {
            apiKeyInput.value = savedApiKey;
        }
        
        // Save API key on input change
        apiKeyInput.addEventListener('input', () => {
            saveApiKey(apiKeyInput.value);
        });
    }
    
    // Clear API key button
    if (clearApiKeyButton) {
        clearApiKeyButton.addEventListener('click', () => {
            apiKeyInput.value = '';
            saveApiKey('');
        });
    }

    const savedHistory = JSON.parse(localStorage.getItem(REPO_HISTORY_KEY) || '[]');
    updateRepoHistory(savedHistory);
}

// Start the app
initialize();
