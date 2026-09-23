"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { UserPlus, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface CreateUserFormProps {
  stations?: { code: string; name: string }[];
  onUserCreated?: () => void;
}

const DEFAULT_STATIONS = [
  { code: "A1", name: "STEP" },
  { code: "A2", name: "Student Activity Centre (SAC)" },
  { code: "B1", name: "LHC-D" },
  { code: "B2", name: "New Sports Complex" },
  { code: "C1", name: "CSE Department" },
  { code: "C2", name: "Silver Jubilee Auditorium (SJA)" },
];

export function CreateUserForm({
  stations = DEFAULT_STATIONS,
  onUserCreated,
}: CreateUserFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("location_operator");
  const [assignedStation, setAssignedStation] = useState(
    stations[0]?.code || "A1"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          role,
          assigned_station: role === "location_operator" ? assignedStation : null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create user");
      }

      setSuccess(`Account for ${email} created successfully!`);
      setEmail("");
      setPassword("");
      if (onUserCreated) {
        onUserCreated();
      }
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="shadow-xs overflow-hidden">
      <CardHeader className="border-b pb-4">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-primary" />
          Provision New Volunteer Account
        </CardTitle>
        <CardDescription className="text-xs mt-1">
          Create individual accounts for event staff. No public registration is permitted.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-6">
        {error && (
          <Alert variant="destructive" className="mb-6 py-3">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert role="status" className="mb-6 py-3 bg-emerald-50 border-emerald-200 text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <AlertDescription className="text-xs">{success}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="create-email" className="text-xs font-medium">
              Email address
            </Label>
            <Input
              id="create-email"
              type="email"
              required
              disabled={loading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="volunteer@event.nitk.edu"
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-password" className="text-xs font-medium">
              Temporary password
            </Label>
            <Input
              id="create-password"
              type="password"
              required
              minLength={6}
              disabled={loading}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-role" className="text-xs font-medium">
              Assigned Role
            </Label>
            <select
              id="create-role"
              value={role}
              disabled={loading}
              onChange={(e) => setRole(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            >
              <option value="location_operator" className="bg-popover text-popover-foreground">
                Location Operator (Station-scoped)
              </option>
              <option value="pavilion_operator" className="bg-popover text-popover-foreground">
                Pavilion Operator (Stage release & cards)
              </option>
              <option value="super_admin" className="bg-popover text-popover-foreground">
                Super Admin (Full event control)
              </option>
            </select>
          </div>

          {role === "location_operator" && (
            <div className="space-y-1.5">
              <Label htmlFor="create-station" className="text-xs font-medium">
                Assigned Game Station
              </Label>
              <select
                id="create-station"
                value={assignedStation}
                disabled={loading}
                onChange={(e) => setAssignedStation(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                {stations.map((s) => (
                  <option key={s.code} value={s.code} className="bg-popover text-popover-foreground">
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Location Operators are restricted to actions at their assigned station.
              </p>
            </div>
          )}

          <div className="pt-2">
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-9 text-xs font-semibold gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
