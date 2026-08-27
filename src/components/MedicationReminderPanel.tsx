import { useState, useEffect, useCallback, useRef } from "react";
import {
  Pill,
  Bell,
  BellOff,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  History,
  Trash2,
  Calendar,
  Sparkles,
  RotateCcw,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface MedicationScheduleItem {
  id: string;
  user_id: string;
  name: string;
  dosage: string;
  times: string[];
  timezone: string;
  active: boolean;
  critical: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface MedicationDoseItem {
  id: string;
  schedule_id: string;
  user_id: string;
  scheduled_for: string;
  status: "TAKEN" | "MISSED" | "SKIPPED" | "PENDING";
  responded_at?: string | null;
  source: "web" | "expo" | "voice";
  created_at?: string;
}

interface MedicationReminderPanelProps {
  userId?: string;
  className?: string;
}

const TIME_PRESETS = [
  { label: "Morning (08:00)", times: ["08:00"] },
  { label: "Morning & Night (08:00, 20:00)", times: ["08:00", "20:00"] },
  { label: "3x Daily (08:00, 14:00, 20:00)", times: ["08:00", "14:00", "20:00"] },
  { label: "Bedtime (21:30)", times: ["21:30"] },
];

export function MedicationReminderPanel({
  userId = "usr_12345",
  className = "",
}: MedicationReminderPanelProps) {
  const [schedules, setSchedules] = useState<MedicationScheduleItem[]>([]);
  const [recentDoses, setRecentDoses] = useState<MedicationDoseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("default");

  // Add Medication Dialog
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medTimes, setMedTimes] = useState("08:00, 20:00");
  const [isCritical, setIsCritical] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Track fired notifications in current minute to avoid double-alerts
  const lastFiredMinute = useRef<string>("");

  // 1. Check browser notification support & permission
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationPermission(Notification.permission);
    } else {
      setNotificationPermission("unsupported");
    }
  }, []);

  // 2. Fetch medication schedules from backend API
  const fetchMedications = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/medications?user_id=${userId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.data) {
          setSchedules(json.data.schedules || []);
          setRecentDoses(json.data.recent_doses || []);
        }
      }
    } catch (err) {
      console.error("Failed to fetch medications:", err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchMedications();
  }, [fetchMedications]);

  // 3. Request Notification Permission
  const requestNotificationAccess = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.error("Browser notifications are not supported on this device.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === "granted") {
        toast.success("Desktop medication reminders activated! You'll receive alerts at scheduled times.");
        new Notification("💊 AI Guardian Reminders Active", {
          body: "You will receive notifications for your daily medication schedule.",
          icon: "/favicon.ico",
        });
      } else if (permission === "denied") {
        toast.error("Notification permission was denied. Reminders cannot appear on your desktop.");
      }
    } catch (err) {
      console.error("Notification permission error:", err);
    }
  };

  // 4. Background Reminder Checker (checks every 20s against local clock)
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const currentHours = String(now.getHours()).padStart(2, "0");
      const currentMinutes = String(now.getMinutes()).padStart(2, "0");
      const currentTimeStr = `${currentHours}:${currentMinutes}`;
      const currentMinuteKey = `${now.toDateString()} ${currentTimeStr}`;

      if (lastFiredMinute.current === currentMinuteKey) return;

      for (const schedule of schedules) {
        if (!schedule.active) continue;
        if (schedule.times.includes(currentTimeStr)) {
          lastFiredMinute.current = currentMinuteKey;

          // Trigger toast
          toast.info(`Time for your medication: ${schedule.name}`, {
            description: `${schedule.dosage} (Scheduled at ${currentTimeStr})`,
            duration: 10000,
          });

          // Trigger browser notification
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            try {
              new Notification(`💊 Medication Reminder: ${schedule.name}`, {
                body: `It's ${currentTimeStr}. Please take ${schedule.dosage}.`,
                icon: "/favicon.ico",
              });
            } catch (err) {
              console.error("Notification trigger error:", err);
            }
          }
        }
      }
    };

    const interval = setInterval(checkReminders, 20000);
    return () => clearInterval(interval);
  }, [schedules]);

  // 5. Log dose response (Taken / Skipped / Missed)
  const handleLogDose = async (
    schedule: MedicationScheduleItem,
    status: "TAKEN" | "SKIPPED" | "MISSED"
  ) => {
    const nowIso = new Date().toISOString();
    try {
      const res = await fetch(`/api/v1/medications/${schedule.id}/dose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          status,
          scheduled_for: nowIso,
          responded_at: nowIso,
          source: "web",
        }),
      });

      if (res.ok) {
        if (status === "TAKEN") {
          toast.success(`✓ Recorded: ${schedule.name} taken!`);
        } else if (status === "SKIPPED") {
          toast.info(`↷ Dose skipped for ${schedule.name}`);
        } else {
          toast.warning(`✕ Dose recorded as MISSED — logged to caregiver timeline.`);
        }
        fetchMedications();
      } else {
        toast.error("Failed to record dose response.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error recording dose.");
    }
  };

  // 6. Create new medication schedule
  const handleCreateMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) {
      setFormError("Please enter medication name.");
      return;
    }
    if (!medDosage.trim()) {
      setFormError("Please enter dosage instructions.");
      return;
    }

    const timesArray = medTimes
      .split(/[,;\s]+/)
      .map((t) => t.trim())
      .filter((t) => /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(t));

    if (timesArray.length === 0) {
      setFormError("Please enter at least one valid time in HH:MM format (e.g. 08:00, 20:00).");
      return;
    }

    try {
      const res = await fetch("/api/v1/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          name: medName.trim(),
          dosage: medDosage.trim(),
          times: timesArray,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
          critical: isCritical,
          active: true,
        }),
      });

      if (res.ok) {
        toast.success(`Added schedule for ${medName.trim()}`);
        setIsDialogOpen(false);
        setMedName("");
        setMedDosage("");
        setMedTimes("08:00, 20:00");
        setIsCritical(false);
        setFormError(null);
        fetchMedications();
      } else {
        const data = await res.json();
        setFormError(data.error?.message || "Failed to create schedule.");
      }
    } catch (err) {
      console.error(err);
      setFormError("Network error saving medication.");
    }
  };

  // 7. Toggle schedule active/inactive
  const handleToggleActive = async (schedule: MedicationScheduleItem) => {
    try {
      const res = await fetch(`/api/v1/medications/${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !schedule.active }),
      });
      if (res.ok) {
        toast.info(`${schedule.name} reminder ${!schedule.active ? "activated" : "paused"}`);
        fetchMedications();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <section className={`card-soft p-5 sm:p-6 ${className}`}>
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-brown">
              <Pill className="size-4 text-primary" /> Medicine Reminders &amp; Daily Schedule
            </h2>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
              Phase 2 Active
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Scheduled reminders notify the patient and record dose compliance on the caregiver timeline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Notification Permission Toggle */}
          {notificationPermission !== "granted" ? (
            <button
              onClick={requestNotificationAccess}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-xs hover:bg-amber-100 transition dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-300"
            >
              <Bell className="size-3.5 animate-bounce" />
              <span>Enable Browser Alerts</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
              <Bell className="size-3 text-emerald-600" />
              <span>Alerts Active</span>
            </span>
          )}

          <button
            onClick={() => setIsDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-90 transition cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Add Medication</span>
          </button>
        </div>
      </div>

      {/* Permission Denied Warning Banner */}
      {notificationPermission === "denied" && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
          <BellOff className="size-4 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <p className="font-semibold">Browser notification permission is blocked</p>
            <p className="mt-0.5 text-destructive/90">
              Reminders will show inside this web page, but desktop alerts are muted. To enable desktop alerts, click the lock / tune icon next to the browser URL and allow notifications.
            </p>
          </div>
        </div>
      )}

      {/* Medication Schedules List */}
      <div className="mt-4 space-y-3">
        {loading ? (
          <div className="py-6 text-center text-xs text-muted-foreground">Loading medication schedules...</div>
        ) : schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-8 text-center bg-secondary/30">
            <Pill className="size-8 text-muted-foreground/50 mb-2" />
            <p className="text-sm font-semibold text-brown">No medication reminders scheduled</p>
            <p className="text-xs text-muted-foreground max-w-sm mt-1">
              Add daily prescriptions to receive timely check-ins and dose tracking.
            </p>
            <button
              onClick={() => setIsDialogOpen(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              <Plus className="size-3.5" /> Add First Medication
            </button>
          </div>
        ) : (
          schedules.map((schedule) => (
            <div
              key={schedule.id}
              className={`group flex flex-col gap-3 rounded-2xl border p-4 transition-all sm:flex-row sm:items-center sm:justify-between ${
                schedule.active
                  ? "border-border bg-card hover:bg-secondary/40 shadow-xs"
                  : "border-border/60 bg-muted/40 opacity-70"
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
                    schedule.critical
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <Pill className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-foreground truncate">{schedule.name}</p>
                    {schedule.critical && (
                      <span className="rounded-full bg-amber-500/15 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        Critical
                      </span>
                    )}
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {schedule.dosage}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="size-3 text-primary/70" />
                    <span>Daily at:</span>
                    <span className="font-semibold text-foreground">
                      {schedule.times.join(", ")}
                    </span>
                    <span className="text-muted-foreground/60">•</span>
                    <span className="text-[11px]">{schedule.timezone}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Log Dose */}
              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  onClick={() => handleLogDose(schedule, "TAKEN")}
                  title="Mark dose as Taken"
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
                >
                  <Check className="size-3.5" />
                  <span>Take</span>
                </button>

                <button
                  onClick={() => handleLogDose(schedule, "SKIPPED")}
                  title="Mark dose as Skipped"
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Skip</span>
                </button>

                <button
                  onClick={() => handleLogDose(schedule, "MISSED")}
                  title="Mark dose as Missed"
                  className="inline-flex items-center gap-1 rounded-xl border border-destructive/20 bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/20 transition cursor-pointer"
                >
                  <XCircle className="size-3.5" />
                  <span>Missed</span>
                </button>

                <button
                  onClick={() => handleToggleActive(schedule)}
                  title={schedule.active ? "Pause reminder" : "Resume reminder"}
                  className="text-[11px] rounded-lg px-2 py-1 text-muted-foreground hover:text-foreground"
                >
                  {schedule.active ? "Pause" : "Resume"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Recent Dose Compliance History Snippet */}
      {recentDoses.length > 0 && (
        <div className="mt-5 pt-4 border-t border-border">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-brown-light uppercase tracking-wider">
            <History className="size-3.5 text-primary" /> Today's Dose Compliance Audit
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {recentDoses.slice(0, 6).map((dose) => {
              const schedule = schedules.find((s) => s.id === dose.schedule_id);
              const medTitle = schedule ? schedule.name : "Dose";
              const timeFormatted = new Date(dose.scheduled_for).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <div
                  key={dose.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
                    dose.status === "TAKEN"
                      ? "bg-emerald-500/10 border-emerald-300 text-emerald-700 dark:text-emerald-300"
                      : dose.status === "SKIPPED"
                      ? "bg-amber-500/10 border-amber-300 text-amber-700 dark:text-amber-300"
                      : "bg-destructive/10 border-destructive/30 text-destructive"
                  }`}
                >
                  {dose.status === "TAKEN" ? (
                    <CheckCircle2 className="size-3 text-emerald-600" />
                  ) : dose.status === "SKIPPED" ? (
                    <RotateCcw className="size-3 text-amber-600" />
                  ) : (
                    <XCircle className="size-3 text-destructive" />
                  )}
                  <span>{medTitle}</span>
                  <span className="opacity-75 font-mono text-[11px]">{timeFormatted}</span>
                  <span className="font-bold text-[10px] uppercase">[{dose.status}]</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Medication Dialog Modal */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-brown">
              <Pill className="size-5 text-primary" />
              Add Medication Schedule
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Configure daily prescription reminders with automatic dose check-ins and caregiver timeline audit.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMedication} className="space-y-4 pt-2">
            {formError && (
              <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Medication Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Medication Name <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Metformin 500mg, Amlodipine 5mg"
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Dosage Instructions */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Dosage &amp; Instructions <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 500mg — 2x daily after meals"
                value={medDosage}
                onChange={(e) => setMedDosage(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Scheduled Times */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Scheduled Times (24-hour HH:MM) <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 08:00, 20:00"
                value={medTimes}
                onChange={(e) => setMedTimes(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMedTimes(preset.times.join(", "))}
                    className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground hover:bg-primary/10 transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Critical Medication Toggle */}
            <div className="flex items-center gap-2 rounded-xl bg-secondary/50 p-3">
              <input
                type="checkbox"
                id="isCriticalCheckbox"
                checked={isCritical}
                onChange={(e) => setIsCritical(e.target.checked)}
                className="size-4 rounded border-border text-primary focus:ring-primary"
              />
              <label htmlFor="isCriticalCheckbox" className="text-xs font-medium text-foreground cursor-pointer select-none">
                Critical medication (highlights dose status on caregiver triage hub)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <button
                type="button"
                onClick={() => setIsDialogOpen(false)}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-90"
              >
                Save Schedule
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
