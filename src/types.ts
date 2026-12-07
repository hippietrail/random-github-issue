const REPO_HISTORY_KEY = 'githubRandomIssueRepos';
const MAX_HISTORY = 5;

// TODO(auth): Storage key for a GitHub Personal Access Token (PAT).
// Authenticated requests raise the GitHub REST API rate limit from 60/hr to 5,000/hr.
const API_KEY_KEY = 'githubRandomIssueApiKey';

const PR_ICON = "⚒️";
const ISSUE_ICON = "⚠️";

// Build timestamp - updated automatically by build.sh
const BUILD_TIME = '2026-12-06T10:51:16.000Z';

type ToggleType = 'prs' | 'issues';

interface GitHubLabel {
    name: string;
    color?: string;
    [key: string]: unknown;
}

interface GitHubIssue {
    state: string;
    number: number;
    title: string;
    html_url: string;
    labels: GitHubLabel[];
    pull_request?: {
        url: string;
        html_url?: string;
        merged_at?: string | null;
    };
    merged?: boolean | null;
    merged_at?: string | null;
    mergeable?: boolean;
}

interface RateLimitState {
    remaining: number | null;
    limit: number | null;
    resetEpochSec: number | null;
    isLimited: boolean;
    pausedRepo: string | null;
    pausedNextUrl: string | null;
    countdownIntervalId: number | null;
}

var appState = {
    entryCount: 0,
    prevIssue: -1,
    optionKeyHeld: false,
    shiftKeyHeld: false,
    cachedRepo: '',
    allIssuesGlobal: [] as GitHubIssue[],
    isPartialFetch: false,
    nextPageUrl: null as string | null,
    toggleStates: {
        prs: false,
        issues: false
    },
    testModeEnabled: false,
    lastFetchTime: null as Date | null,
    currentPageFetched: 0,
    rateLimit: {
        remaining: null,
        limit: null,
        resetEpochSec: null,
        isLimited: false,
        pausedRepo: null,
        pausedNextUrl: null,
        countdownIntervalId: null
    } as RateLimitState
};
