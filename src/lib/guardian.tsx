import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type RiskLevel = "normal" | "warning" | "emergency";
export type Mode = "elderly" | "pregnancy";

export type Vitals = {
  heartRate: number;
  steps: number;
  movement: number; // 0-100 activity index
  inactiveMinutes: number;
  bp: string;
};

export type Contact = { name: string; relation: string; phone: string };

export type Profile = {
  name: string;
  age: number;
  bloodGroup: string;
  conditions: string[];
  medications: string[];
  notes: string;
  contacts: Contact[];
};

type Guardian = {
  mode: Mode;
  setMode: (m: Mode) => void;
  vitals: Vitals;
  risk: RiskLevel;
  reasons: string[];
  history: number[];
  alertActive: boolean;
  countdown: number;
  awaitingResponse: boolean;
  responseCountdown: number;
  triggerAlert: (reasons?: string[]) => void;
  cancelAlert: () => void;
  confirmOkay: () => void;
  escalate: () => void;
  simulateFall: () => void;
  reportSymptom: (symptom: string) => void;
  lastEvent: string | null;
  profile: Profile;
  setProfile: (p: Profile) => void;
};

const GuardianContext = createContext<Guardian | null>(null);

const defaultProfile: Profile = {
  name: "Anita Rao",
  age: 68,
  bloodGroup: "O+",
  conditions: ["Hypertension", "Type 2 Diabetes", "Mild arthritis"],
  medications: ["Metformin 500mg — 2x daily", "Amlodipine 5mg — morning", "Vitamin D — weekly"],
  notes: "Allergic to penicillin. Uses walking stick outdoors.",
  contacts: [
    { name: "Ravi Rao", relation: "Son", phone: "+91 98765 43210" },
    { name: "Dr. Mehta", relation: "Family physician", phone: "+91 98111 22334" },
    { name: "City Care Hospital", relation: "Hospital", phone: "+91 44 4000 1000" },
  ],
};

export function GuardianProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>("elderly");
  const [profile, setProfile] = useState<Profile>(defaultProfile);
  const [vitals, setVitals] = useState<Vitals>({
    heartRate: 78,
    steps: 2140,
    movement: 62,
    inactiveMinutes: 4,
    bp: "126/82",
  });
  const [history, setHistory] = useState<number[]>(() =>
    Array.from({ length: 24 }, (_, i) => 74 + Math.round(Math.sin(i / 2) * 5)),
  );
  const [risk, setRisk] = useState<RiskLevel>("normal");
  const [reasons, setReasons] = useState<string[]>(["Vitals and movement within normal range"]);
  const [alertActive, setAlertActive] = useState(false);
  const [countdown, setCountdown] = useState(30);
  const [awaitingResponse, setAwaitingResponse] = useState(false);
  const [responseCountdown, setResponseCountdown] = useState(20);
  const [lastEvent, setLastEvent] = useState<string | null>(null);
  const forced = useRef(false);

  // simulated live vitals
  useEffect(() => {
    const id = setInterval(() => {
      setVitals((v) => {
        const hr = Math.max(52, Math.min(148, v.heartRate + Math.round((Math.random() - 0.5) * 8)));
        const movement = Math.max(0, Math.min(100, v.movement + Math.round((Math.random() - 0.5) * 14)));
        setHistory((h) => [...h.slice(-23), hr]);
        return {
          ...v,
          heartRate: hr,
          movement,
          steps: v.steps + (movement > 25 ? Math.round(Math.random() * 6) : 0),
          inactiveMinutes: movement > 20 ? 0 : v.inactiveMinutes + 1,
        };
      });
    }, 2200);
    return () => clearInterval(id);
  }, []);

  // AI risk evaluation
  useEffect(() => {
    if (forced.current) return;
    const r: string[] = [];
    let level: RiskLevel = "normal";
    if (vitals.heartRate > 115) {
      r.push(`Heart rate ${vitals.heartRate} bpm is above the safe range (60–110 bpm)`);
      level = "warning";
    }
    if (vitals.heartRate < 55) {
      r.push(`Heart rate ${vitals.heartRate} bpm is unusually low`);
      level = "warning";
    }
    if (vitals.inactiveMinutes >= 5) {
      r.push(`No meaningful movement detected for ${vitals.inactiveMinutes} intervals`);
      level = "warning";
    }
    if (vitals.heartRate > 130 && vitals.movement < 15) {
      r.push("High heart rate combined with no movement — pattern matches a collapse event");
      level = "emergency";
    }
    setRisk(level);
    setReasons(r.length ? r : ["Vitals, movement and routine match this person's 7-day baseline"]);
  }, [vitals]);

  // emergency countdown
  useEffect(() => {
    if (!alertActive) return;
    if (countdown <= 0) return;
    const id = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [alertActive, countdown]);

  // no-response detection
  useEffect(() => {
    if (!awaitingResponse) return;
    if (responseCountdown <= 0) {
      setAwaitingResponse(false);
      forced.current = true;
      setRisk("emergency");
      setReasons((r) => ["No response to the check-in prompt within 20 seconds", ...r]);
      setAlertActive(true);
      setCountdown(30);
      return;
    }
    const id = setTimeout(() => setResponseCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [awaitingResponse, responseCountdown]);

  const triggerAlert = useCallback((rs?: string[]) => {
    forced.current = true;
    setRisk("emergency");
    if (rs?.length) setReasons(rs);
    setAlertActive(true);
    setCountdown(30);
  }, []);

  const cancelAlert = useCallback(() => {
    forced.current = false;
    setAlertActive(false);
    setAwaitingResponse(false);
    setCountdown(30);
    setResponseCountdown(20);
    setRisk("normal");
    setReasons(["User confirmed they are safe — monitoring resumed"]);
    setLastEvent("Alert cancelled by user");
  }, []);

  const confirmOkay = useCallback(() => {
    setAwaitingResponse(false);
    setResponseCountdown(20);
    forced.current = false;
    setRisk("normal");
    setReasons(["User responded to the check-in — no assistance needed"]);
    setLastEvent("Check-in answered");
  }, []);

  const escalate = useCallback(() => {
    setAwaitingResponse(false);
    triggerAlert();
  }, [triggerAlert]);

  const simulateFall = useCallback(() => {
    forced.current = true;
    setVitals((v) => ({ ...v, movement: 3, heartRate: 132, inactiveMinutes: 6 }));
    setRisk("warning");
    setReasons([
      "Sudden downward acceleration detected by the motion sensor",
      "Movement dropped to near zero immediately afterwards",
      "Heart rate spiked to 132 bpm — consistent with a fall",
    ]);
    setLastEvent("Possible fall detected");
    setAwaitingResponse(true);
    setResponseCountdown(20);
  }, []);

  const reportSymptom = useCallback((symptom: string) => {
    forced.current = true;
    setRisk("warning");
    setReasons([
      `Reported symptom: ${symptom}`,
      "Symptom is flagged high-risk for the third trimester",
      "Combined with elevated resting heart rate over the last hour",
    ]);
    setLastEvent(`Symptom reported: ${symptom}`);
    setAwaitingResponse(true);
    setResponseCountdown(20);
  }, []);

  const value = useMemo(
    () => ({
      mode,
      setMode,
      vitals,
      risk,
      reasons,
      history,
      alertActive,
      countdown,
      awaitingResponse,
      responseCountdown,
      triggerAlert,
      cancelAlert,
      confirmOkay,
      escalate,
      simulateFall,
      reportSymptom,
      lastEvent,
      profile,
      setProfile,
    }),
    [
      mode,
      vitals,
      risk,
      reasons,
      history,
      alertActive,
      countdown,
      awaitingResponse,
      responseCountdown,
      triggerAlert,
      cancelAlert,
      confirmOkay,
      escalate,
      simulateFall,
      reportSymptom,
      lastEvent,
      profile,
    ],
  );

  return <GuardianContext.Provider value={value}>{children}</GuardianContext.Provider>;
}

export function useGuardian() {
  const ctx = useContext(GuardianContext);
  if (!ctx) throw new Error("useGuardian must be used inside GuardianProvider");
  return ctx;
}

export const riskMeta: Record<RiskLevel, { label: string; dot: string; chip: string }> = {
  normal: { label: "Normal", dot: "bg-[var(--success)]", chip: "bg-[var(--success)]/10 text-[var(--success)]" },
  warning: { label: "Warning", dot: "bg-[var(--warning)]", chip: "bg-[var(--warning)]/15 text-brown" },
  emergency: { label: "Emergency", dot: "bg-destructive", chip: "bg-destructive/10 text-destructive" },
};
