import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { map, startWith, switchMap } from 'rxjs';
import { SalonService } from '../../../@core/services/salon.service';

/**
 * Campo "Capacidad" de los formularios de evento: botones para sumar entradas
 * extra y, en conciertos, aviso de cuántos puestos tiene el mapa de mesas.
 * Pasar de ese número se permite: queda a decisión del admin.
 */
@Component({
  selector: 'app-capacidad-campo',
  imports: [ReactiveFormsModule, InputText],
  template: `
    <div class="adm-field">
        <label for="ev-capacidad">Capacidad</label>
        <input pInputText id="ev-capacidad" type="number" min="1" step="1" [formControl]="control()" />
        <div class="cap-extra" role="group" aria-label="Agregar entradas extra">
            <small>Agregar extra:</small>
            @for (n of extras; track n) {
                <button type="button" class="cap-chip" (click)="sumar(n)">+{{ n }}</button>
            }
            <span class="cap-manual">
                <input #extra type="number" min="1" step="1" placeholder="Otra" aria-label="Cantidad extra" (input)="0"
                    (keydown.enter)="$event.preventDefault(); sumar(+extra.value); extra.value = ''" />
                <button type="button" class="cap-chip" [disabled]="!(+extra.value > 0)" (click)="sumar(+extra.value); extra.value = ''">Sumar</button>
            </span>
        </div>
        <p class="adm-hint">Personas en total, con el acceso de las botellas.</p>
        @if (category() === 'concierto' && puestosMapa()) {
            @if (exceso() > 0) {
                <p class="cap-aviso cap-aviso--warn">
                    <i class="pi pi-exclamation-triangle"></i>
                    El mapa de mesas tiene {{ puestosMapa() }} puestos. Las {{ exceso() }} entradas de más no tendrán puesto en el mapa: queda a tu decisión.
                </p>
            } @else {
                <p class="cap-aviso">
                    <i class="pi pi-info-circle"></i>
                    El mapa de mesas tiene {{ puestosMapa() }} puestos disponibles.
                </p>
            }
        }
    </div>
  `,
  styles: `
    .cap-extra {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;

      small {
        color: var(--text-muted);
        font-size: 0.78rem;
      }
    }

    .cap-chip {
      padding: 0.25rem 0.7rem;
      border: 1px solid var(--border);
      border-radius: 999px;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;

      &:hover {
        border-color: var(--primary);
        color: var(--primary);
      }
    }

    .cap-manual {
      display: inline-flex;
      gap: 0.3rem;

      input {
        width: 4.5rem;
        padding: 0.22rem 0.5rem;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--surface);
        color: var(--text);
        font: inherit;
        font-size: 0.8rem;
      }
    }

    .cap-chip:disabled {
      opacity: 0.5;
      cursor: default;
      pointer-events: none;
    }

    .cap-aviso {
      display: flex;
      gap: 0.45rem;
      margin: 0;
      color: var(--text-muted);
      font-size: 0.8rem;

      .pi {
        margin-top: 0.15rem;
      }
    }

    .cap-aviso--warn {
      color: var(--warning, #f59e0b);
    }
  `
})
export class CapacidadCampoComponent {
  private salonService = inject(SalonService);

  readonly control = input.required<FormControl<number | null>>();
  readonly category = input<string | null | undefined>(null);

  readonly extras = [10, 25, 50];

  /** Total de puestos del mapa (sale del plano, no de un número fijo). */
  readonly puestosMapa = toSignal(
    this.salonService.plano$.pipe(map(p => p.mesas.reduce((s, m) => s + m.asientos.length, 0))),
    { initialValue: 0 }
  );

  private readonly valor = toSignal(
    toObservable(this.control).pipe(switchMap(c => c.valueChanges.pipe(startWith(c.value)))),
    { initialValue: null }
  );

  readonly exceso = computed(() => Number(this.valor() ?? 0) - this.puestosMapa());

  sumar(n: number) {
    n = Math.floor(n);
    if (!(n > 0)) return;
    const c = this.control();
    c.setValue(Number(c.value ?? 0) + n);
    c.markAsDirty();
  }
}
