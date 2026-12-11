import { NewTournamentForm } from "./NewTournamentForm";

export default function NewTournamentPage() {
  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          Three short steps
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
          New tournament
        </h1>
      </header>
      <NewTournamentForm />
    </div>
  );
}
