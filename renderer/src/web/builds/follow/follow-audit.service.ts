import { Injectable, signal } from '@angular/core';
import type { AuditDataset } from './follow-audit';

// Loads official Patch 1.0 RePoE skill/support tags + keystones once per window for Minha Build diagnostics.
@Injectable({ providedIn: 'root' })
export class FollowAuditData {
  readonly dataset = signal<AuditDataset | null>(null);
  private started = false;

  load(): void {
    if (this.started) return;
    this.started = true;
    void fetch('data/poe2-audit-1-0.json')
      .then((r) => (r.ok ? (r.json() as Promise<AuditDataset>) : null))
      .then((d) => {
        if (d && d.skills && d.supports) this.dataset.set(d);
      })
      .catch(() => undefined);
  }
}
