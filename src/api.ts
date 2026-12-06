async function fetchGitHubIssues(repo: string, fetchMore: boolean = false): Promise<GitHubIssue[]> {
    appendOutput('fetchGitHubIssues()', undefined, undefined, true);

    if (fetchMore && !appState.testModeEnabled) {
        appendOutput('⚠️ Shift+click only works in test mode', undefined, undefined);
        return appState.allIssuesGlobal;
    }

    if (appState.allIssuesGlobal.length > 0 && !fetchMore) {
        appendOutput('Using cached issues.', undefined, undefined, true);
        return appState.allIssuesGlobal;
    }

    if (fetchMore) {
        const nextPage = appState.currentPageFetched + 1;
        appendOutput(`Fetching additional page ${nextPage}...`, undefined, undefined);
    } else {
        appendOutput('Fetching issues...', undefined, undefined, true);
    }

    // let url = new URL('https://github.com');
    const API_HOST = ['api', 'github', 'com'].join('.');
    let url = new URL(`https://${API_HOST}`);

    url.pathname = `/repos/${repo}/issues`;
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(appState.currentPageFetched + 1));
    url.searchParams.set('state', 'all');

    let allIssues = fetchMore ? appState.allIssuesGlobal : [];
    let currentPage = appState.currentPageFetched + 1;
    const maxPages = appState.testModeEnabled ? appState.currentPageFetched + 1 : Number.POSITIVE_INFINITY;

    while (currentPage <= maxPages) {
        appendOutput(`Fetching page ${currentPage}...`, undefined, undefined, true);

        // TODO(auth): Attach GitHub PAT here to increase rate limit from 60 to 5,000 req/hr.
        // Note: Fine-grained PATs ('github_pat_...') prefer 'Bearer', while classic ('ghp_...') accept both.
        const headers: Record<string, string> = {
            'Accept': 'application/vnd.github+json'
        };
        const apiKey = loadApiKey();
        if (apiKey) {
            headers['Authorization'] = `Bearer ${apiKey}`;
            appendOutput('Using API token for authentication', undefined, undefined, true);
        }

        const response = await fetch(url, { headers });
        if (!response.ok) {
            if (response.status === 403) {
                const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
                const rateLimitReset = response.headers.get('X-RateLimit-Reset');
                const resetTime = rateLimitReset ? new Date(parseInt(rateLimitReset, 10) * 1000).toLocaleTimeString() : 'unknown';

                appendOutput('⚠️ API rate limit reached!', undefined, undefined);
                appendOutput(`Rate limit remaining: ${rateLimitRemaining || '0'}`, undefined, undefined);
                appendOutput(`Rate limit resets at: ${resetTime}`, undefined, undefined);
                appendOutput(`Continuing with ${allIssues.length} issues already fetched...`, undefined, undefined);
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

    appState.allIssuesGlobal = allIssues;
    appState.currentPageFetched = currentPage;
    appState.lastFetchTime = new Date();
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
        let candidatePool: GitHubIssue[] = [];

        if (appState.toggleStates.prs) {
            appendOutput('Debug: Processing PR toggle...', undefined, undefined, true);
            const allPrs = allIssues.filter(issue => issue.pull_request);
            const openUnmergedPrs = allPrs.filter(issue =>
                issue.pull_request && issue.pull_request?.merged_at === null && issue.state === 'open'
            );
            appendOutput(`Filtering: Found ${openUnmergedPrs.length} open unmerged PRs`, undefined, undefined, true);
            candidatePool = [...candidatePool, ...openUnmergedPrs];
        }

        if (appState.toggleStates.issues) {
            appendOutput('Debug: Processing Issues toggle...', undefined, undefined, true);
            const allIssuesOnly = allIssues.filter(issue => !issue.pull_request);
            const openIssues = allIssuesOnly.filter(issue => issue.state === 'open');
            appendOutput(`Filtering: Found ${openIssues.length} open issues`, undefined, undefined, true);
            candidatePool = [...candidatePool, ...openIssues];
        }

        appendOutput(`Debug: Final candidate pool size: ${candidatePool.length}`, undefined, undefined, true);
        if (candidatePool.length === 0) {
            appendOutput('No items found for selected type(s).', undefined, undefined);
            if (appState.optionKeyHeld) {
                appendOutput(`Debug: PRs toggle: ${appState.toggleStates.prs}, Issues toggle: ${appState.toggleStates.issues}`, undefined, undefined, true);
                appendOutput('Debug: Make sure at least one toggle button is active (green)', undefined, undefined, true);
            }
        } else {
            for (let i = 0; i < 3; i++) {
                const randomItem = candidatePool[Math.floor(Math.random() * candidatePool.length)];
                if (randomItem.number !== appState.prevIssue) {
                    const emoji = randomItem.pull_request ? '🛠️' : '⚠️';
                    appendOutput(`${emoji} ${randomItem.title}`, randomItem.number, randomItem.html_url);
                    appState.prevIssue = randomItem.number;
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
        setTimeout(() => {
            fetchButton.classList.remove('spin');
        }, 1000);
    }
}
