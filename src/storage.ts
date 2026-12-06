const storage = {
    get: (key: string): string | null => localStorage.getItem(key),
    set: (key: string, value: string): void => localStorage.setItem(key, value),
    remove: (key: string): void => localStorage.removeItem(key)
};

function saveToRepoHistory(repo: string): void {
    const history: string[] = JSON.parse(storage.get(REPO_HISTORY_KEY) || '[]');
    const updatedHistory = [repo, ...history.filter((r: string) => r !== repo)].slice(0, MAX_HISTORY);
    storage.set(REPO_HISTORY_KEY, JSON.stringify(updatedHistory));
    updateRepoHistory(updatedHistory);
}

function updateRepoHistory(history: string[]): void {
    const datalist = document.getElementById('repo-history');
    if (datalist) {
        datalist.innerHTML = history
            .map(repo => `<option value="${repo}">${repo}</option>`)
            .join('');
    }
}

// TODO(auth): Wire these token persistence helpers to a settings modal or prompt.
// Fine-grained PATs only need read-only "Issues" and "Pull requests" permissions on public repos.
function saveApiKey(apiKey: string): void {
    if (apiKey) {
        storage.set(API_KEY_KEY, apiKey);
        appendOutput('API token saved (stored locally)', undefined, undefined, true);
    } else {
        storage.remove(API_KEY_KEY);
        appendOutput('API token cleared', undefined, undefined, true);
    }
}

function loadApiKey(): string | null {
    return storage.get(API_KEY_KEY);
}
