import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Status } from "@/enums/Status";
import { ticketTypes } from "@/interfaces/RaiseTicket";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import { useGetClientMasterQuery, useGetTransporterMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";
import { useCreateRaiseTicketMutation } from "@/store/services/api/RaiseTicket";

type AddRaisedTicketProps = {
  isDark: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export function AddRaisedTicket({ isDark, onClose, onSaved }: AddRaisedTicketProps) {
  const { data: clients = [], isLoading: clientsLoading, isError: clientsError } = useGetClientMasterQuery();
  const { data: allVehicles = [], isLoading: vehiclesLoading, isError: vehiclesError } = useGetVehicleMasterQuery();
  const [createTicket, { isLoading: isSaving }] = useCreateRaiseTicketMutation();
  const [client, setClient] = useState("");
  const [transporter, setTransporter] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [ticketType, setTicketType] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors({
    client: ["clientId", "client_id"],
    transporter: ["transporterId", "transporter_id"],
    vehicle: ["vehicleId", "vehicle_id"],
    ticketType: ["ticket_type", "type"],
    description: ["description"],
  });

  const {
    data: transporters = [],
    isLoading: transportersLoading,
    isError: transportersError,
  } = useGetTransporterMasterQuery(client ? { client } : undefined, { skip: !client });

  const vehicles = useMemo(() => {
    return allVehicles.filter((item) => {
      const clientOk = !client || !item.clientId || item.clientId === client;
      const transporterOk = !transporter || item.transporterId === transporter;
      return clientOk && transporterOk;
    });
  }, [allVehicles, client, transporter]);

  useEffect(() => {
    if (!transporter) return;
    if (transporters.some((item) => item.id === transporter)) return;
    setTransporter("");
    setVehicle("");
  }, [transporter, transporters]);

  useEffect(() => {
    if (!vehicle) return;
    if (vehicles.some((item) => item.id === vehicle)) return;
    setVehicle("");
  }, [vehicle, vehicles]);

  const onClientChange = (next: string) => {
    setClient(next);
    setTransporter("");
    setVehicle("");
    clearFieldError("client");
    clearFieldError("transporter");
    clearFieldError("vehicle");
  };

  const onTransporterChange = (next: string) => {
    setTransporter(next);
    setVehicle("");
    clearFieldError("transporter");
    clearFieldError("vehicle");
  };

  const onVehicleChange = (next: string) => {
    setVehicle(next);
    clearFieldError("vehicle");
  };

  const inputClass = `h-9 w-full appearance-none rounded-md border px-3 pr-8 text-[12px] outline-none transition focus:ring-2 ${
    isDark
      ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10 [color-scheme:dark]"
      : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100 [color-scheme:light]"
  }`;

  const labelClass = `mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    if (!ticketType || !description.trim()) {
      const errors: { ticketType?: string; description?: string } = {};
      if (!ticketType) errors.ticketType = "Select a ticket type.";
      if (!description.trim()) errors.description = "Describe the issue.";
      setFormError("");
      setFieldErrors(errors);
      return;
    }
    setFormError("");
    clearFieldErrors();
    try {
      await createTicket({
        client: client || undefined,
        transporter: transporter || undefined,
        vehicle: vehicle || undefined,
        ticketType,
        description: description.trim(),
        status: Status.ACTIVE,
        reason: "New ticket raised",
      }).unwrap();
      toast.success("Ticket raised.");
      onSaved();
    } catch (error) {
      setFormError(applyApiError(error, "Could not raise the ticket. Please try again."));
    }
  };

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") onClose();
  };

  const selectField = (
    value: string,
    onChange: (next: string) => void,
    placeholder: string,
    options: { id: string; name: string }[],
    loading: boolean,
    failed: boolean,
    loadingLabel: string,
    errorLabel: string,
  ) => (
    <span className="relative block">
      <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">{placeholder}</option>
        {loading ? <option disabled>{loadingLabel}</option> : null}
        {failed ? <option disabled>{errorLabel}</option> : null}
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
    </span>
  );

  return (
    <div className="fixed inset-0 z-[800] flex items-center justify-center p-2 sm:p-4" onKeyDown={closeOnEscape}>
      <button type="button" aria-label="Close raise ticket form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="raised-ticket-title"
        className={`relative app-dialog-panel flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${
          isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"
        }`}
      >
        <header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
          <div>
            <p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Support</p>
            <h2 id="raised-ticket-title" className="text-[15px] font-semibold">Raise a Ticket</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
          >
            <X className="h-5 w-5 stroke-[3]" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
          {formError ? (
            <p role="alert" className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
              {formError}
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className={labelClass}>Client <span className="font-normal text-slate-500">(Optional)</span></span>
              {selectField(client, onClientChange, "Select Client", clients, clientsLoading, clientsError, "Loading clients...", "Could not load clients")}
              <FieldError message={fieldErrors.client} isDark={isDark} />
            </label>

            <label className="block min-w-0">
              <span className={labelClass}>Transporter <span className="font-normal text-slate-500">(Optional)</span></span>
              {selectField(transporter, onTransporterChange, "Select Transporter", transporters, transportersLoading, transportersError, "Loading transporters...", "Could not load transporters")}
              <FieldError message={fieldErrors.transporter} isDark={isDark} />
            </label>

            <label className="block min-w-0">
              <span className={labelClass}>Vehicle <span className="font-normal text-slate-500">(Optional)</span></span>
              {selectField(vehicle, onVehicleChange, "Select Vehicle", vehicles, vehiclesLoading, vehiclesError, "Loading vehicles...", "Could not load vehicles")}
              <FieldError message={fieldErrors.vehicle} isDark={isDark} />
            </label>

            <label className="block min-w-0">
              <span className={labelClass}>Ticket Type <span className="text-rose-400">*</span></span>
              <span className="relative block">
                <select
                  value={ticketType}
                  onChange={(event) => {
                    setTicketType(event.target.value);
                    setFormError("");
                    clearFieldError("ticketType");
                  }}
                  aria-invalid={Boolean(fieldErrors.ticketType)}
                  className={inputClass}
                >
                  <option value="">Select</option>
                  {ticketTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </span>
              <FieldError message={fieldErrors.ticketType} isDark={isDark} />
            </label>

            <label className="block min-w-0 sm:col-span-2">
              <span className={labelClass}>Description <span className="text-rose-400">*</span></span>
              <textarea
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setFormError("");
                  clearFieldError("description");
                }}
                aria-invalid={Boolean(fieldErrors.description)}
                rows={4}
                placeholder="Describe your issue..."
                className={`w-full resize-y rounded-md border px-3 py-2 text-[12px] outline-none transition focus:ring-2 ${
                  isDark
                    ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10"
                    : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
                }`}
              />
              <FieldError message={fieldErrors.description} isDark={isDark} />
            </label>
          </div>
        </div>

        <footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
          <button
            type="button"
            onClick={onClose}
            className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setClient("");
              setTransporter("");
              setVehicle("");
              setTicketType("");
              setDescription("");
              setFormError("");
              clearFieldErrors();
            }}
            className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className={`flex h-9 items-center justify-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${
              isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
            }`}
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {isSaving ? "Raising..." : "Raise Ticket"}
          </button>
        </footer>
      </form>
    </div>
  );
}