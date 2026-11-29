import { describeAuthError, useAuth, useLists } from "@shoplist/core";
import { useState } from "react";

import { AccountSheet } from "../components/AccountSheet";
import { ListsView } from "../components/ListsView";
import { describeError } from "../lib/errors";
import { navigate, paths } from "../lib/router";

export function ListsScreen() {
  const { user, logout, upgradeAccount } = useAuth();
  const { lists, loading, error, refresh, createList } = useLists();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const saveAccount = async (username: string, password: string) => {
    setSavingAccount(true);
    setAccountError(null);
    try {
      await upgradeAccount(username, password);
      setAccountOpen(false);
    } catch (err) {
      setAccountError(describeAuthError(err as Error, "upgrade"));
    } finally {
      setSavingAccount(false);
    }
  };

  const create = async (name: string) => {
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createList(name);
      navigate(paths.list(created.id));
    } catch (err) {
      setCreateError(describeError(err as Error, { rolledBack: false }));
    } finally {
      setCreating(false);
    }
  };

  const shownError = createError ?? (error ? "Nie udało się wczytać list. Sprawdź połączenie." : null);

  return (
    <>
      <ListsView
        userName={user?.display_name ?? ""}
        isGuest={user?.is_guest ?? false}
        username={user?.username ?? null}
        onSaveAccount={() => {
          setAccountError(null);
          setAccountOpen(true);
        }}
        lists={lists}
        loading={loading}
        error={shownError}
        creating={creating}
        onCreate={create}
        onLogout={() => void logout()}
        onRetry={() => {
          setCreateError(null);
          void refresh();
        }}
      />
      {accountOpen && (
        <AccountSheet
          saving={savingAccount}
          error={accountError}
          onSave={(username, password) => void saveAccount(username, password)}
          onClose={() => setAccountOpen(false)}
        />
      )}
    </>
  );
}
