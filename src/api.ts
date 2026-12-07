const API_HOST = ['api', 'github', 'com'].join('.');

function resetRepoCacheIfNeeded(repo: string): void {
    if (appState.cachedRepo && appState.cachedRepo !== repo) {
        appendOutput(`Repo changed (${appState.cachedRepo} -> ${repo}), clearing cache.`, undefined, undefined, true);
        appState.allIssuesGlobal = [];
        appState.currentPageFetched = 0;
        appState.isPartialFetch = false;
        appState.nextPageUrl = null;
        appState.prevIssue = -1;
        clearRateLimitCountdown(false);
    }
    appState.cachedRepo = repo;
}

function syncRateLimitHeaders(headers: Headers): void {
    const remainingHeader = headers.get('X-RateLimit-Remaining');
    const limitHeader = headers.get('X-RateLimit-Limit');
    const resetHeader = headers.get('X-RateLimit-Reset');

    if (remainingHeader !== null) {
        appState.rateLimit.remaining = parseInt(remainingHeader, 10);
    }
    if (limitHeader !== null) {
        appState.rateLimit.limit = parseInt(limitHeader, 10);
    }
    if (resetHeader !== null) {
        appState.rateLimit.resetEpochSec = parseInt(resetHeader, 10);
    }
    updateRateLimitDisplay();
}

function clearRateLimitCountdown(resetQuotaState: boolean): void {
    if (appState.rateLimit.countdownIntervalId !== null) {
        window.clearInterval(appState.rateLimit.countdownIntervalId);
        appState.rateLimit.countdownIntervalId = null;
    }
    appState.rateLimit.isLimited = false;
    appState.rateLimit.pausedRepo = null;
    appState.rateLimit.pausedNextUrl = null;
    if (resetQuotaState) {
        appState.rateLimit.remaining = null;
    }
    updateRateLimitDisplay();
}

function startRateLimitCountdown(repo: string, failedUrl: string, resetEpochSec: number): void {
    if (appState.rateLimit.countdownIntervalId !== null) {
        window.clearInterval(appState.rateLimit.countdownIntervalId);
    }

    appState.rateLimit.isLimited = true;
    appState.rateLimit.resetEpochSec = resetEpochSec;
    appState.rateLimit.pausedRepo = repo;
    appState.rateLimit.pausedNextUrl = failedUrl;
    updateRateLimitDisplay();

    appState.rateLimit.countdownIntervalId = window.setInterval(() => {
        const nowSec = Math.floor(Date.now() / 1000);
        if (nowSec >= resetEpochSec) {
            const repoToResume = appState.rateLimit.pausedRepo;
            clearRateLimitCountdown(true);
            if (repoToResume && repoInput.value.trim() === repoToResume) {
                appendOutput(`✅ Rate limit reset! Auto-resuming fetch for ${repoToResume}...`, undefined, undefined);
                void resumePausedFetch(repoToResume);
            } else {
                appendOutput('✅ GitHub API rate limit has reset! You can search again.', undefined, undefined);
            }
        } else {
            updateRateLimitDisplay();
        }
    }, 1000);
}

async function resumePausedFetch(repo: string): Promise<void> {
    if (appState.toggleStates.prs || appState.toggleStates.issues) {
        await getRandomIssue(repo);
    } else {
        setLoadingState(true);
        try {
            await fetchGitHubIssues(repo, false);
            appendOutput(`✅ Resumed and completed fetch (${appState.allIssuesGlobal.length} total items).`, undefined, undefined);
        } catch (error) {
            if (error instanceof Error) {
                appendOutput(`Error resuming fetch: ${error.message}`, undefined, undefined);
            }
        } finally {
            setLoadingState(false);
        }
    }
}

async function fetchGitHubIssues(repo: string, fetchMore: boolean = false): Promise<GitHubIssue[]> {
    appendOutput('fetchGitHubIssues()', undefined, undefined, true);
    resetRepoCacheIfNeeded(repo);

    if (fetchMore && !appState.testModeEnabled) {
        appendOutput('⚠️ Shift+click only works in test mode', undefined, undefined);
        return appState.allIssuesGlobal;
    }

    const canResumePartial = appState.isPartialFetch && appState.nextPageUrl !== null && !appState.rateLimit.isLimited;

    if (appState.allIssuesGlobal.length > 0 && !fetchMore && !canResumePartial) {
        appendOutput('Using cached issues.', undefined, undefined, true);
        return appState.allIssuesGlobal;
    }

    let url: URL;
    if (canResumePartial && appState.nextPageUrl) {
        url = new URL(appState.nextPageUrl);
        appendOutput(`Resuming fetch from page ${appState.currentPageFetched + 1}...`, undefined, undefined);
    } else if (fetchMore && appState.nextPageUrl) {
        url = new URL(appState.nextPageUrl);
        appendOutput(`Fetching additional page ${appState.currentPageFetched + 1}...`, undefined, undefined);
    } else {
        url = new URL(`https://${API_HOST}`);
        url.pathname = `/repos/${repo}/issues`;
        url.searchParams.set('per_page', '100');
        url.searchParams.set('page', String(appState.currentPageFetched + 1));
        url.searchParams.set('state', 'all');
        if (fetchMore) {
            appendOutput(`Fetching additional page ${appState.currentPageFetched + 1}...`, undefined, undefined);
        } else {
            appendOutput('Fetching issues...', undefined, undefined, true);
        }
    }

    let allIssues = (fetchMore || canResumePartial) ? appState.allIssuesGlobal : [];
    let currentPage = appState.currentPageFetched + 1;
    const maxPages = appState.testModeEnabled ? appState.currentPageFetched + 1 : Number.POSITIVE_INFINITY;

    while (currentPage <= maxPages) {
        appendOutput(`Fetching page ${currentPage}...`, undefined, undefined, true);

        // TODO(auth): Attach a GitHub Personal Access Token here when auth UI is enabled.
        // Unauthenticated requests get 60 req/hr; authenticated requests get 5,000 req/hr.
        // Fine-grained PATs ('github_pat_...') use 'Bearer <token>'; classic PATs ('ghp_...') accept 'Bearer' or 'token'.
        const headers: Record<string, string> = {
            'Accept': 'application/vnd.github+json'
        };
        const apiKey = loadApiKey();
        if (apiKey) {
            headers['Authorization'] = `Bearer ${apiKey}`;
            appendOutput('Using API token for authentication', undefined, undefined, true);
        }

        const response = await fetch(url, { headers });
        syncRateLimitHeaders(response.headers);

        if (!response.ok) {
            const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
            const isRateLimited = response.status === 429 || (response.status === 403 && rateLimitRemaining === '0');

            if (isRateLimited) {
                const rateLimitReset = response.headers.get('X-RateLimit-Reset');
                const resetEpochSec = rateLimitReset ? parseInt(rateLimitReset, 10) : Math.floor(Date.now() / 1000) + 60;
                const resetTime = new Date(resetEpochSec * 1000).toLocaleTimeString();

                appState.isPartialFetch = true;
                appState.nextPageUrl = url.toString();
                startRateLimitCountdown(repo, url.toString(), resetEpochSec);

                appendOutput(`⚠️ API rate limit reached at page ${currentPage}!`, undefined, undefined);
                appendOutput(`⏳ Resets at ${resetTime} — countdown started in header (will auto-resume).`, undefined, undefined);
                if (allIssues.length > 0) {
                    appendOutput(`Continuing with ${allIssues.length} items already fetched so far...`, undefined, undefined);
                }
                break;
            }
            throw new Error(`Failed to fetch issues (page ${currentPage}): ${response.statusText}`);
        }

        const issues = await response.json() as GitHubIssue[];
        appendOutput(`Fetched page ${currentPage}, ${issues.length} more issues...`, undefined, undefined, true);
        allIssues = [...allIssues, ...issues];
        appState.currentPageFetched = currentPage;
        updateStatusFields(allIssues);

        const linkHeader = response.headers.get('Link');
        const nextLink = linkHeader?.match(/<(.*)>; rel="next"/)?.[1];

        if (!nextLink) {
            appState.isPartialFetch = false;
            appState.nextPageUrl = null;
            break;
        }

        appState.nextPageUrl = nextLink;
        if (appState.testModeEnabled) {
            appState.isPartialFetch = true;
        }

        appendOutput(`Next link: ${nextLink}...`, undefined, undefined, true);
        url = new URL(nextLink);
        currentPage++;
    }

    appState.allIssuesGlobal = allIssues;
    appState.lastFetchTime = new Date();
    updateFetchStatus();
    updateDiceButtonState();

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
            const openUnmergedPrs = allIssues.filter(issue =>
                issue.pull_request && issue.pull_request?.merged_at === null && issue.state === 'open'
            );
            appendOutput(`Filtering: Found ${openUnmergedPrs.length} open unmerged PRs`, undefined, undefined, true);
            candidatePool = [...candidatePool, ...openUnmergedPrs];
        }

        if (appState.toggleStates.issues) {
            const openIssues = allIssues.filter(issue => !issue.pull_request && issue.state === 'open');
            appendOutput(`Filtering: Found ${openIssues.length} open issues`, undefined, undefined, true);
            candidatePool = [...candidatePool, ...openIssues];
        }

        if (candidatePool.length === 0) {
            appendOutput('No items found for selected type(s).', undefined, undefined);
        } else {
            for (let i = 0; i < 3; i++) {
                const randomItem = candidatePool[Math.floor(Math.random() * candidatePool.length)];
                if (randomItem.number !== appState.prevIssue || candidatePool.length === 1) {
                    const emoji = randomItem.pull_request ? '🛠️' : '⚠️';
                    appendOutput(emoji + ' ' + randomItem.title, randomItem.number, randomItem.html_url);
                    appState.prevIssue = randomItem.number;
                    break;
                }
            }
        }
    } catch (error) {
        if (error instanceof Error) {
            appendOutput('Error fetching issues: ' + error.message, undefined, undefined);
        } else {
            appendOutput('Unknown error occurred.', undefined, undefined);
        }
    } finally {
        setLoadingState(false);
        updateDiceButtonState();
        setTimeout(() => {
            fetchButton.classList.remove('spin');
        }, 1000);
    }
}
