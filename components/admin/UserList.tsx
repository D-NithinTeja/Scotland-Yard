"use client";

import { useState } from "react";
import { toIST } from "@/lib/utils/time";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Users,
  Trash2,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Shield,
  X,
} from "lucide-react";

export interface ProvisionedUser {
  id: string;
  email: string;
  role: string;
  assigned_station: string | null;
  created_at: string;
}

interface UserListProps {
  users: ProvisionedUser[];
  currentUserId?: string;
  onUserDeleted?: () => void;
}

export function UserList({
  users,
  currentUserId,
  onUserDeleted,
}: UserListProps) {
  const [userToDelete, setUserToDelete] = useState<ProvisionedUser | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function getRoleBadge(role: string) {
    switch (role) {
      case "super_admin":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800">
            Super Admin
          </span>
        );
      case "pavilion_operator":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
            Pavilion Operator
          </span>
        );
      case "location_operator":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-900 border border-blue-300 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800">
            Location Operator
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-muted text-muted-foreground border">
            {role}
          </span>
        );
    }
  }

  async function handleConfirmDelete() {
    if (!userToDelete || isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(userToDelete.id)}`, {
        method: "DELETE",
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to remove user account.");
      }

      setSuccessMessage(`Account for "${userToDelete.email}" was successfully removed.`);
      setUserToDelete(null);
      if (onUserDeleted) {
        onUserDeleted();
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "An unexpected error occurred."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Card className="shadow-xs overflow-hidden">
        <CardHeader className="border-b pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Provisioned Staff &amp; Volunteers ({users.length})
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Active accounts with database-enforced role permissions.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <div className="p-4 sm:p-6 space-y-4">
          {/* Notification Messages */}
          {successMessage && (
            <Alert className="border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 py-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <AlertDescription className="text-xs font-medium">
                {successMessage}
              </AlertDescription>
            </Alert>
          )}

          {deleteError && (
            <Alert variant="destructive" className="py-2.5">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription className="text-xs font-medium">
                {deleteError}
              </AlertDescription>
            </Alert>
          )}

          {users.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground text-sm border border-dashed rounded-lg">
              No staff accounts provisioned yet. Use the form above to add volunteers.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-muted-foreground font-medium border-b text-xs">
                  <tr>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Assigned Station</th>
                    <th className="py-3 px-4">Created (IST)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-foreground">
                  {users.map((u) => {
                    const isSelf = currentUserId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-muted/40 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-xs sm:text-sm">
                          <div className="flex items-center gap-2">
                            <span>{u.email}</span>
                            {isSelf && (
                              <Badge
                                variant="secondary"
                                className="text-3xs font-mono font-bold px-1.5 py-0 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                              >
                                You
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">{getRoleBadge(u.role)}</td>
                        <td className="py-3.5 px-4 font-mono text-xs">
                          {u.assigned_station ? (
                            <Badge variant="outline" className="font-mono text-xs font-medium">
                              {u.assigned_station}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground text-xs font-mono">
                          {toIST(u.created_at)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isSelf ? (
                            <span className="text-3xs text-muted-foreground italic">Active Session</span>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              data-testid={`delete-user-${u.id}`}
                              onClick={() => {
                                setUserToDelete(u);
                                setDeleteError(null);
                              }}
                              className="h-8 px-2.5 text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 hover:bg-rose-500/10 cursor-pointer gap-1.5 font-medium"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-desc"
            className="w-full max-w-md bg-card text-card-foreground border border-border rounded-2xl shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-destructive/10 text-destructive border border-destructive/20 shrink-0">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="delete-dialog-title" className="text-base font-bold text-foreground">
                  Remove Staff Account
                </h3>
                <p id="delete-dialog-desc" className="text-xs text-muted-foreground mt-1">
                  Are you sure you want to remove{" "}
                  <strong className="text-foreground font-mono">{userToDelete.email}</strong>?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                disabled={isDeleting}
                aria-label="Close dialog"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-muted/50 border border-border/80 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Account Role:</span>
                <span className="font-semibold text-foreground">{userToDelete.role.replace("_", " ")}</span>
              </div>
              {userToDelete.assigned_station && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Assigned Station:</span>
                  <span className="font-mono font-bold text-foreground">{userToDelete.assigned_station}</span>
                </div>
              )}
              <p className="text-2xs text-rose-500 dark:text-rose-400 font-medium pt-1">
                ⚠️ This account will be immediately deleted from authentication and lose all event access.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeleting}
                onClick={() => setUserToDelete(null)}
                className="h-9 px-4 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>

              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="h-9 px-4 text-xs font-bold gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Removing…</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete User</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
