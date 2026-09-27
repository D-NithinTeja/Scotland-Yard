"use client";

import { toIST } from "@/lib/utils/time";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, Shield, MapPin } from "lucide-react";

export interface ProvisionedUser {
  id: string;
  email: string;
  role: string;
  assigned_station: string | null;
  created_at: string;
}

interface UserListProps {
  users: ProvisionedUser[];
}

export function UserList({ users }: UserListProps) {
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

  return (
    <Card className="shadow-xs overflow-hidden">
      <CardHeader className="border-b pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          Provisioned Staff &amp; Volunteers ({users.length})
        </CardTitle>
        <CardDescription className="text-xs mt-1">
          Active accounts with database-enforced role permissions.
        </CardDescription>
      </CardHeader>

      <div className="p-4 sm:p-6">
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
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-xs sm:text-sm">
                      {u.email}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
