import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  ClipboardList,
  Droplet,
  Pill,
  Phone,
  StickyNote,
  UserPlus,
  Pencil,
  Trash2,
  Star,
  RotateCcw,
  PhoneCall,
  UserCheck,
  ShieldCheck,
  Plus,
  AlertCircle,
} from "lucide-react";
import { useGuardian, type Contact } from "@/lib/guardian";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Health Profile & Emergency Contacts — AI Guardian" },
      {
        name: "description",
        content:
          "Manage medical information, conditions, medications, and interactive emergency contact notification chain.",
      },
      { property: "og:title", content: "Health Profile & Emergency Contacts — AI Guardian" },
      {
        property: "og:description",
        content: "Medical record and emergency contacts shared with responders.",
      },
    ],
  }),
  component: ProfileScreen,
});

const ROLE_PRESETS = [
  "Primary Caregiver",
  "Son",
  "Daughter",
  "Family Physician",
  "Community Health (ASHA)",
  "Neighbour",
  "Hospital Dispatch",
];

function ProfileScreen() {
  const {
    profile,
    setProfile,
    addContact,
    editContact,
    deleteContact,
    setPrimaryContact,
    resetDefaultContacts,
  } = useGuardian();

  // Contact Dialog State
  const [isContactDialogOpen, setIsContactDialogOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactRelation, setContactRelation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit Profile / Notes Dialog State
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editAge, setEditAge] = useState(68);
  const [editBloodGroup, setEditBloodGroup] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [newCondition, setNewCondition] = useState("");
  const [newMedication, setNewMedication] = useState("");

  const handleOpenAddContact = () => {
    setEditingIndex(null);
    setContactName("");
    setContactRelation("");
    setContactPhone("");
    setIsPrimary(profile.contacts.length === 0);
    setFormError(null);
    setIsContactDialogOpen(true);
  };

  const handleOpenEditContact = (index: number) => {
    const contact = profile.contacts[index];
    if (!contact) return;
    setEditingIndex(index);
    setContactName(contact.name);
    setContactRelation(contact.relation);
    setContactPhone(contact.phone);
    setIsPrimary(!!contact.isPrimary || index === 0);
    setFormError(null);
    setIsContactDialogOpen(true);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim()) {
      setFormError("Please enter the contact's name.");
      return;
    }
    if (!contactRelation.trim()) {
      setFormError("Please specify their relation or role.");
      return;
    }
    if (!contactPhone.trim()) {
      setFormError("Please provide a valid phone number.");
      return;
    }

    const contactPayload: Contact = {
      name: contactName.trim(),
      relation: contactRelation.trim(),
      phone: contactPhone.trim(),
      isPrimary,
    };

    if (editingIndex !== null) {
      editContact(editingIndex, contactPayload);
      toast.success(`Updated contact "${contactPayload.name}"`);
    } else {
      addContact(contactPayload);
      toast.success(`Added "${contactPayload.name}" to emergency contacts`);
    }

    setIsContactDialogOpen(false);
  };

  const handleDeleteContact = (index: number, name: string) => {
    deleteContact(index);
    toast.info(`Removed "${name}" from emergency contacts`);
  };

  const handleSetPrimary = (index: number, name: string) => {
    setPrimaryContact(index);
    toast.success(`"${name}" is now the primary 1st responder`);
  };

  const handleResetDefaults = () => {
    resetDefaultContacts();
    toast.success("Emergency contacts restored to demo defaults");
  };

  const handleOpenEditProfile = () => {
    setEditName(profile.name);
    setEditAge(profile.age);
    setEditBloodGroup(profile.bloodGroup);
    setEditNotes(profile.notes);
    setIsProfileDialogOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfile((prev) => ({
      ...prev,
      name: editName.trim() || prev.name,
      age: editAge || prev.age,
      bloodGroup: editBloodGroup.trim() || prev.bloodGroup,
      notes: editNotes.trim() || prev.notes,
    }));
    setIsProfileDialogOpen(false);
    toast.success("Health profile details updated");
  };

  const handleAddCondition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCondition.trim()) return;
    setProfile((prev) => ({
      ...prev,
      conditions: [...prev.conditions, newCondition.trim()],
    }));
    setNewCondition("");
    toast.success("Medical condition added");
  };

  const handleRemoveCondition = (conditionToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((c) => c !== conditionToRemove),
    }));
    toast.info(`Removed condition "${conditionToRemove}"`);
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedication.trim()) return;
    setProfile((prev) => ({
      ...prev,
      medications: [...prev.medications, newMedication.trim()],
    }));
    setNewMedication("");
    toast.success("Medication added");
  };

  const handleRemoveMedication = (medicationToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      medications: prev.medications.filter((m) => m !== medicationToRemove),
    }));
    toast.info(`Removed medication`);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brown-light">Medical Record</p>
          <h1 className="text-2xl font-semibold">Health &amp; Emergency Contacts</h1>
        </div>
        <button
          onClick={handleOpenEditProfile}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold shadow-xs transition hover:bg-secondary"
        >
          <Pencil className="size-3.5 text-primary" />
          Edit Profile
        </button>
      </header>

      {/* Patient Profile Card */}
      <section className="card-soft flex items-center gap-4 p-5">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow-xs">
          {profile.name.charAt(0)}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-lg font-semibold text-brown truncate">{profile.name}</p>
          <p className="text-sm text-muted-foreground">
            {profile.age} years old • Blood Group <span className="font-semibold text-foreground">{profile.bloodGroup}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-secondary/80 px-3 py-1.5 text-xs font-semibold text-primary">
          <Droplet className="size-4 text-primary" />
          <span>{profile.bloodGroup}</span>
        </div>
      </section>

      {/* Emergency Contacts Section */}
      <section className="card-soft p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-brown">
              <Phone className="size-4 text-primary" /> Emergency Contacts &amp; Notification Chain
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Responders in this chain receive automated SOS alerts and escalation calls in sequential order.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleResetDefaults}
              title="Reset to default demo contacts"
              className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              Reset
            </button>
            <button
              onClick={handleOpenAddContact}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition hover:opacity-90 cursor-pointer"
            >
              <UserPlus className="size-3.5" />
              Add Contact
            </button>
          </div>
        </div>

        {/* Contacts List */}
        <div className="mt-4 space-y-3">
          {profile.contacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-8 text-center bg-secondary/30">
              <Phone className="size-8 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-semibold text-brown">No emergency contacts configured</p>
              <p className="text-xs text-muted-foreground max-w-sm mt-1">
                Add family members, caregivers, or physicians who should be alerted when an emergency is detected.
              </p>
              <button
                onClick={handleOpenAddContact}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
              >
                <UserPlus className="size-3.5" /> Add First Contact
              </button>
            </div>
          ) : (
            profile.contacts.map((c, index) => {
              const isPrimaryContact = c.isPrimary || index === 0;
              return (
                <div
                  key={c.id || `${c.phone}-${index}`}
                  className={`group relative flex flex-col gap-3 rounded-2xl border p-4 transition-all sm:flex-row sm:items-center sm:justify-between ${
                    isPrimaryContact
                      ? "border-primary/30 bg-primary/[0.03] shadow-xs"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex size-11 shrink-0 items-center justify-center rounded-xl font-bold text-sm ${
                        isPrimaryContact
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-secondary text-primary"
                      }`}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                        {isPrimaryContact && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                            <Star className="size-3 fill-primary text-primary" />
                            1st Responder
                          </span>
                        )}
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {c.relation}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <Phone className="size-3 text-primary/70" />
                        <span className="font-mono">{c.phone}</span>
                        <span className="text-muted-foreground/60">•</span>
                        <span className="text-[11px]">Chain priority: #{index + 1}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    <a
                      href={`tel:${c.phone.replace(/\s/g, "")}`}
                      title={`Call ${c.name}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
                    >
                      <PhoneCall className="size-3.5" />
                      <span>Call</span>
                    </a>

                    {!isPrimaryContact && (
                      <button
                        onClick={() => handleSetPrimary(index, c.name)}
                        title="Set as Primary 1st Responder"
                        className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground hover:bg-secondary"
                      >
                        <Star className="size-3.5" />
                        <span className="hidden sm:inline">Set Primary</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleOpenEditContact(index)}
                      title="Edit Contact"
                      className="rounded-xl border border-border bg-card p-1.5 text-muted-foreground transition hover:text-foreground hover:bg-secondary"
                    >
                      <Pencil className="size-3.5" />
                    </button>

                    <button
                      onClick={() => handleDeleteContact(index, c.name)}
                      title="Delete Contact"
                      className="rounded-xl border border-border bg-card p-1.5 text-destructive/80 transition hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Conditions Section */}
      <section className="card-soft p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-brown">
            <ClipboardList className="size-4 text-primary" /> Important Conditions
          </h2>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {profile.conditions.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm font-medium text-foreground"
            >
              {c}
              <button
                onClick={() => handleRemoveCondition(c)}
                className="text-muted-foreground hover:text-destructive"
                title={`Remove ${c}`}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
        <form onSubmit={handleAddCondition} className="mt-3 flex gap-2">
          <input
            type="text"
            placeholder="Add new condition (e.g. Asthma, Osteoporosis)..."
            value={newCondition}
            onChange={(e) => setNewCondition(e.target.value)}
            className="flex-1 rounded-xl border border-input bg-background px-3.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
          >
            <Plus className="size-3.5" /> Add
          </button>
        </form>
      </section>

      {/* Medications Section */}
      <section className="card-soft p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold text-brown">
          <Pill className="size-4 text-primary" /> Active Medications &amp; Dosage
        </h2>
        <ul className="mt-3 space-y-2">
          {profile.medications.map((m) => (
            <li
              key={m}
              className="flex items-center justify-between rounded-xl bg-secondary/70 px-4 py-2.5 text-sm font-medium"
            >
              <span>{m}</span>
              <button
                onClick={() => handleRemoveMedication(m)}
                className="text-muted-foreground hover:text-destructive text-sm"
                title="Remove medication"
              >
                &times;
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={handleAddMedication} className="mt-3 flex gap-2">
          <input
            type="text"
            placeholder="Add medication (e.g. Aspirin 75mg — daily morning)..."
            value={newMedication}
            onChange={(e) => setNewMedication(e.target.value)}
            className="flex-1 rounded-xl border border-input bg-background px-3.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
          >
            <Plus className="size-3.5" /> Add
          </button>
        </form>
      </section>

      {/* Notes for Responders */}
      <section className="card-soft p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold text-brown">
          <StickyNote className="size-4 text-primary" /> Critical Notes for First Responders
        </h2>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {profile.notes || "No special instructions recorded."}
        </p>
      </section>

      {/* Add / Edit Contact Modal Dialog */}
      <Dialog open={isContactDialogOpen} onOpenChange={setIsContactDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-brown">
              <UserCheck className="size-5 text-primary" />
              {editingIndex !== null ? "Edit Emergency Contact" : "Add Emergency Contact"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Configure contact details for automated SOS escalation, voice dispatch, and SMS alerts.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveContact} className="space-y-4 pt-2">
            {formError && (
              <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Full Name <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ravi Rao, Dr. Mehta"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Relation / Role */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Relationship / Role <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Son, Primary Caregiver, Physician"
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ROLE_PRESETS.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setContactRelation(role)}
                    className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground hover:bg-primary/10 transition"
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            {/* Phone Number */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Phone Number <span className="text-destructive">*</span>
              </label>
              <input
                type="tel"
                required
                placeholder="e.g. +91 98765 43210"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* Primary Toggle */}
            <div className="flex items-center gap-2 rounded-xl bg-secondary/50 p-3">
              <input
                type="checkbox"
                id="isPrimaryCheckbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
                className="size-4 rounded border-border text-primary focus:ring-primary"
              />
              <label htmlFor="isPrimaryCheckbox" className="text-xs font-medium text-foreground cursor-pointer select-none">
                Set as Primary 1st Responder (notified immediately upon alert trigger)
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <button
                type="button"
                onClick={() => setIsContactDialogOpen(false)}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-90"
              >
                {editingIndex !== null ? "Save Changes" : "Add Contact"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Profile Modal Dialog */}
      <Dialog open={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-brown">
              <ShieldCheck className="size-5 text-primary" />
              Edit Health Profile
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Update fundamental patient identification and responder medical notes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Patient Full Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Age</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  required
                  value={editAge}
                  onChange={(e) => setEditAge(Number(e.target.value))}
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Blood Group</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. O+, A+, B+"
                  value={editBloodGroup}
                  onChange={(e) => setEditBloodGroup(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Notes for Responders</label>
              <textarea
                rows={3}
                placeholder="Important allergies, emergency notes, accessibility details..."
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-xl border border-input bg-background p-3 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <button
                type="button"
                onClick={() => setIsProfileDialogOpen(false)}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-90"
              >
                Save Profile
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
