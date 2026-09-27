"use client";

import { useState } from "react";
import { CreateUserForm } from "@/components/admin/CreateUserForm";
import { UserList, type ProvisionedUser } from "@/components/admin/UserList";

interface UserManagementClientProps {
  initialUsers: ProvisionedUser[];
  stations: { code: string; name: string }[];
  currentUserId?: string;
}

export function UserManagementClient({
  initialUsers,
  stations,
  currentUserId,
}: UserManagementClientProps) {
  const [users, setUsers] = useState<ProvisionedUser[]>(initialUsers);

  async function refreshUsers() {
    try {
      const res = await fetch("/api/admin/users");
      if (res.ok) {
        const data = await res.json();
        if (data.users) {
          setUsers(data.users);
        }
      }
    } catch {
      // Ignore refresh error
    }
  }

  return (
    <div className="space-y-8">
      <CreateUserForm stations={stations} onUserCreated={refreshUsers} />
      <UserList
        users={users}
        currentUserId={currentUserId}
        onUserDeleted={refreshUsers}
      />
    </div>
  );
}
