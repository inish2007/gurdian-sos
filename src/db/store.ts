import type {
  UserRecord,
  EventRecord,
  RiskAssessmentRecord,
  InterventionRecord,
  AlertRecord,
  AlertAcknowledgmentRecord,
  AlertActionRecord,
  DeliveryAttemptRecord,
  TimelineEntryRecord,
  IdempotencyKeyRecord,
  MedicationRecord,
  MedicationDoseRecord,
} from "./schema";
import { generatePrefixedId } from "./id";

/**
 * In-Memory Database Store for AI Guardian Backend
 * Provides deterministic state management, unique constraints, and fast lookups.
 */
export class MemoryDatabase {
  public users = new Map<string, UserRecord>();
  public events = new Map<string, EventRecord>();
  public eventsByClientEventId = new Map<string, string>(); // client_event_id -> id
  public riskAssessments = new Map<string, RiskAssessmentRecord>();
  public interventions = new Map<string, InterventionRecord>();
  public alerts = new Map<string, AlertRecord>();
  public alertAcknowledgments = new Map<string, AlertAcknowledgmentRecord>();
  public alertActions = new Map<string, AlertActionRecord>();
  public deliveryAttempts = new Map<string, DeliveryAttemptRecord>();
  public timelineEntries = new Map<string, TimelineEntryRecord>();
  public idempotencyKeys = new Map<string, IdempotencyKeyRecord>();
  public medications = new Map<string, MedicationRecord>();
  public medicationDoses = new Map<string, MedicationDoseRecord>();

  constructor() {
    this.seedDemoData();
  }

  public reset(): void {
    this.users.clear();
    this.events.clear();
    this.eventsByClientEventId.clear();
    this.riskAssessments.clear();
    this.interventions.clear();
    this.alerts.clear();
    this.alertAcknowledgments.clear();
    this.alertActions.clear();
    this.deliveryAttempts.clear();
    this.timelineEntries.clear();
    this.idempotencyKeys.clear();
    this.medications.clear();
    this.medicationDoses.clear();
    this.seedDemoData();
  }

  public seedDemoData(): void {
    const now = new Date().toISOString();
    const demoUser: UserRecord = {
      id: "usr_grandma_demo",
      name: "Grandma",
      role: "PATIENT",
      mode: "ELDERLY",
      language: "en",
      phone: "+15551234567",
      caregiver_ids: ["usr_caregiver_01", "usr_caregiver_02"],
      responder_ids: ["usr_asha_01"],
      created_at: now,
      updated_at: now,
    };
    this.users.set(demoUser.id, demoUser);
  }

  // --- Users ---
  public getUser(id: string): UserRecord | undefined {
    return this.users.get(id);
  }

  public createUser(user: Omit<UserRecord, "id" | "created_at" | "updated_at"> & { id?: string }): UserRecord {
    const id = user.id ?? generatePrefixedId("usr");
    const now = new Date().toISOString();
    const record: UserRecord = {
      ...user,
      id,
      created_at: now,
      updated_at: now,
    };
    this.users.set(id, record);
    return record;
  }

  // --- Events ---
  public getEvent(id: string): EventRecord | undefined {
    return this.events.get(id);
  }

  public getEventByClientEventId(clientEventId: string): EventRecord | undefined {
    const id = this.eventsByClientEventId.get(clientEventId);
    return id ? this.events.get(id) : undefined;
  }

  public createEvent(event: Omit<EventRecord, "id" | "created_at"> & { id?: string }): EventRecord {
    if (event.client_event_id) {
      const existingId = this.eventsByClientEventId.get(event.client_event_id);
      if (existingId) {
        const existing = this.events.get(existingId);
        if (existing) return existing;
      }
    }

    const id = event.id ?? generatePrefixedId("evt");
    const now = new Date().toISOString();
    const record: EventRecord = {
      ...event,
      id,
      created_at: now,
    };

    this.events.set(id, record);
    if (record.client_event_id) {
      this.eventsByClientEventId.set(record.client_event_id, id);
    }
    return record;
  }

  // --- Risk Assessments ---
  public createRiskAssessment(
    risk: Omit<RiskAssessmentRecord, "id" | "created_at"> & { id?: string }
  ): RiskAssessmentRecord {
    const id = risk.id ?? generatePrefixedId("rsk");
    const now = new Date().toISOString();
    const record: RiskAssessmentRecord = {
      ...risk,
      id,
      created_at: now,
    };
    this.riskAssessments.set(id, record);
    return record;
  }

  public getRiskAssessmentByEventId(eventId: string): RiskAssessmentRecord | undefined {
    for (const record of this.riskAssessments.values()) {
      if (record.event_id === eventId) return record;
    }
    return undefined;
  }

  // --- Interventions ---
  public createIntervention(
    intervention: Omit<InterventionRecord, "id" | "created_at" | "updated_at"> & { id?: string }
  ): InterventionRecord {
    const id = intervention.id ?? generatePrefixedId("int");
    const now = new Date().toISOString();
    const record: InterventionRecord = {
      ...intervention,
      id,
      created_at: now,
      updated_at: now,
    };
    this.interventions.set(id, record);
    return record;
  }

  public getIntervention(id: string): InterventionRecord | undefined {
    return this.interventions.get(id);
  }

  public updateIntervention(id: string, updates: Partial<InterventionRecord>): InterventionRecord | undefined {
    const existing = this.interventions.get(id);
    if (!existing) return undefined;
    const updated: InterventionRecord = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.interventions.set(id, updated);
    return updated;
  }

  // --- Alerts ---
  public createAlert(alert: Omit<AlertRecord, "id" | "created_at" | "updated_at"> & { id?: string }): AlertRecord {
    const id = alert.id ?? generatePrefixedId("alt");
    const now = new Date().toISOString();
    const record: AlertRecord = {
      ...alert,
      id,
      created_at: now,
      updated_at: now,
    };
    this.alerts.set(id, record);
    return record;
  }

  public getAlert(id: string): AlertRecord | undefined {
    return this.alerts.get(id);
  }

  public getAlertByEventId(eventId: string): AlertRecord | undefined {
    for (const record of this.alerts.values()) {
      if (record.event_id === eventId) return record;
    }
    return undefined;
  }

  public listActiveAlerts(): AlertRecord[] {
    return Array.from(this.alerts.values())
      .filter((alert) => alert.status !== "RESOLVED")
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public updateAlert(id: string, updates: Partial<AlertRecord>): AlertRecord | undefined {
    const existing = this.alerts.get(id);
    if (!existing) return undefined;
    const updated: AlertRecord = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.alerts.set(id, updated);
    return updated;
  }

  // --- Acknowledgments ---
  public createAcknowledgment(
    ack: Omit<AlertAcknowledgmentRecord, "id" | "created_at"> & { id?: string }
  ): AlertAcknowledgmentRecord {
    const id = ack.id ?? generatePrefixedId("ack");
    const now = new Date().toISOString();
    const record: AlertAcknowledgmentRecord = {
      ...ack,
      id,
      created_at: now,
    };
    this.alertAcknowledgments.set(id, record);
    return record;
  }

  public getAcknowledgmentsByAlert(alertId: string): AlertAcknowledgmentRecord[] {
    return Array.from(this.alertAcknowledgments.values())
      .filter((ack) => ack.alert_id === alertId)
      .sort((a, b) => new Date(a.acknowledged_at).getTime() - new Date(b.acknowledged_at).getTime());
  }

  // --- Actions ---
  public createAction(action: Omit<AlertActionRecord, "id" | "created_at"> & { id?: string }): AlertActionRecord {
    const id = action.id ?? generatePrefixedId("act");
    const now = new Date().toISOString();
    const record: AlertActionRecord = {
      ...action,
      id,
      created_at: now,
    };
    this.alertActions.set(id, record);
    return record;
  }

  public getActionsByAlert(alertId: string): AlertActionRecord[] {
    return Array.from(this.alertActions.values())
      .filter((act) => act.alert_id === alertId)
      .sort((a, b) => new Date(b.performed_at).getTime() - new Date(a.performed_at).getTime());
  }

  // --- Delivery Attempts ---
  public createDeliveryAttempt(
    delivery: Omit<DeliveryAttemptRecord, "id" | "created_at"> & { id?: string }
  ): DeliveryAttemptRecord {
    const id = delivery.id ?? generatePrefixedId("del");
    const now = new Date().toISOString();
    const record: DeliveryAttemptRecord = {
      ...delivery,
      id,
      created_at: now,
    };
    this.deliveryAttempts.set(id, record);
    return record;
  }

  public getDeliveryAttemptsByAlert(alertId: string): DeliveryAttemptRecord[] {
    return Array.from(this.deliveryAttempts.values()).filter((del) => del.alert_id === alertId);
  }

  // --- Timeline Entries ---
  public createTimelineEntry(
    entry: Omit<TimelineEntryRecord, "id" | "created_at"> & { id?: string }
  ): TimelineEntryRecord {
    const id = entry.id ?? generatePrefixedId("tml");
    const now = new Date().toISOString();
    const record: TimelineEntryRecord = {
      ...entry,
      id,
      created_at: now,
    };
    this.timelineEntries.set(id, record);
    return record;
  }

  public getTimelineByAlert(alertId: string): TimelineEntryRecord[] {
    return Array.from(this.timelineEntries.values())
      .filter((entry) => entry.alert_id === alertId)
      .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());
  }

  // --- Idempotency ---
  public getIdempotency(key: string): IdempotencyKeyRecord | undefined {
    return this.idempotencyKeys.get(key);
  }

  public saveIdempotency(
    record: Omit<IdempotencyKeyRecord, "id" | "created_at"> & { id?: string }
  ): IdempotencyKeyRecord {
    const id = record.id ?? generatePrefixedId("idm");
    const now = new Date().toISOString();
    const fullRecord: IdempotencyKeyRecord = {
      ...record,
      id,
      created_at: now,
    };
    this.idempotencyKeys.set(record.key, fullRecord);
    return fullRecord;
  }

  public checkOrSetIdempotency(
    key: string,
    targetType: IdempotencyKeyRecord["target_type"],
    targetId: string,
    responseBody?: Record<string, unknown>,
    responseStatus = 200
  ): boolean {
    if (this.idempotencyKeys.has(key)) {
      return false; // Already exists
    }
    const id = generatePrefixedId("idm");
    const now = new Date().toISOString();
    this.idempotencyKeys.set(key, {
      id,
      key,
      target_type: targetType,
      target_id: targetId,
      response_body: responseBody ?? null,
      response_status: responseStatus,
      created_at: now,
    });
    return true; // Newly set
  }

  // --- Medications ---
  public getMedication(id: string): MedicationRecord | undefined {
    return this.medications.get(id);
  }

  public listMedicationsByUser(userId: string): MedicationRecord[] {
    return Array.from(this.medications.values())
      .filter((med) => med.user_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public createMedication(
    med: Omit<MedicationRecord, "id" | "created_at" | "updated_at"> & { id?: string }
  ): MedicationRecord {
    const id = med.id ?? generatePrefixedId("med");
    const now = new Date().toISOString();
    const record: MedicationRecord = {
      ...med,
      id,
      created_at: now,
      updated_at: now,
    };
    this.medications.set(id, record);
    return record;
  }

  public updateMedication(id: string, updates: Partial<MedicationRecord>): MedicationRecord | undefined {
    const existing = this.medications.get(id);
    if (!existing) return undefined;
    const updated: MedicationRecord = {
      ...existing,
      ...updates,
      id: existing.id,
      user_id: existing.user_id,
      updated_at: new Date().toISOString(),
    };
    this.medications.set(id, updated);
    return updated;
  }

  public deleteMedication(id: string): boolean {
    return this.medications.delete(id);
  }

  // --- Medication Doses ---
  public createMedicationDose(
    dose: Omit<MedicationDoseRecord, "id" | "created_at"> & { id?: string }
  ): MedicationDoseRecord {
    const id = dose.id ?? generatePrefixedId("dos");
    const now = new Date().toISOString();
    const record: MedicationDoseRecord = {
      ...dose,
      id,
      created_at: now,
    };
    this.medicationDoses.set(id, record);
    return record;
  }

  public listMedicationDosesBySchedule(scheduleId: string): MedicationDoseRecord[] {
    return Array.from(this.medicationDoses.values())
      .filter((d) => d.schedule_id === scheduleId)
      .sort((a, b) => new Date(b.scheduled_for).getTime() - new Date(a.scheduled_for).getTime());
  }

  public listMedicationDosesByUser(userId: string, limit = 50): MedicationDoseRecord[] {
    return Array.from(this.medicationDoses.values())
      .filter((d) => d.user_id === userId)
      .sort((a, b) => new Date(b.scheduled_for).getTime() - new Date(a.scheduled_for).getTime())
      .slice(0, limit);
  }
}

export const db = new MemoryDatabase();

