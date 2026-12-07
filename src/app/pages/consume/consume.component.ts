import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DecimalPipe, formatNumber } from '@angular/common';
import { MessageService } from 'primeng/api';
import { environment } from '../../../environments/environment.developer';
import { EventsService } from '../../@core/services/events.service';
import { TasaService } from '../../@core/services/tasa.service';
import { eventImage, ticketeraHost } from '../../@core/utils/event-utils';
import { LineaConsumo, MenuEvento, ProductoMenu } from '../../@core/models/menu.model';
import { PurchaseStepsComponent } from '../../shared/components/purchase-steps/purchase-steps.component';
import { PriceSummaryComponent } from '../../shared/components/price-summary/price-summary.component';

interface SelectedItem {
  id: number;
  name: string;
  cantidad: number;
  total: number;
}

/** El mismo tope por producto que valida el backend. */
const MAX_POR_PRODUCTO = 50;

/** Ticketera externa: personas por compra de consumo (el backend valida 1..10). */
const MAX_PERSONAS = 10;

@Component({
  selector: 'app-consume',
  imports: [DecimalPipe, PurchaseStepsComponent, PriceSummaryComponent],
  templateUrl: './consume.component.html',
  styleUrl: './consume.component.scss'
})
export class ConsumeComponent implements OnInit {
  private eventsService = inject(EventsService);
  private messageService = inject(MessageService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tasaService = inject(TasaService);
  private locale = inject(LOCALE_ID);

  readonly apiImg = environment.apiImg;
  readonly max = MAX_POR_PRODUCTO;
  readonly maxPersonas = MAX_PERSONAS;
  idEvent!: number;
  name = signal('');
  wallpaper = signal('');
  /** Entradas elegidas en el paso anterior. */
  selected: SelectedItem[] = [];
  /** Puestos elegidos en el mapa del salón ("5A"). */
  asientos: string[] = [];

  menu = signal<MenuEvento | null>(null);
  loading = signal(true);
  private cart = signal<Record<string, number>>({});

  /** Filtro de la carta: una sección del menú o todas. */
  readonly filtros = [
    { valor: 'todo', etiqueta: 'Todo', icono: 'pi pi-th-large' },
    { valor: 'Comidas', etiqueta: 'Comida', icono: 'pi pi-shopping-bag' },
    { valor: 'Con alcohol', etiqueta: 'Bebidas', icono: 'pi pi-star' },
    { valor: 'Sin alcohol', etiqueta: 'Sin alcohol', icono: 'pi pi-heart' }
  ];
  filtro = signal('todo');
  secciones = computed(() =>
    (this.menu()?.secciones ?? []).filter(s => this.filtro() === 'todo' || s.nombre === this.filtro())
  );
  /** Productos por sección, para el contador de cada filtro. */
  conteo = computed(() => {
    const total: Record<string, number> = { todo: 0 };
    for (const s of this.menu()?.secciones ?? []) {
      total[s.nombre] = s.productos.length;
      total['todo'] += s.productos.length;
    }
    return total;
  });

  lineas = computed<LineaConsumo[]>(() =>
    (this.menu()?.secciones ?? [])
      .flatMap(s => s.productos)
      .filter(p => this.qty(p) > 0)
      .map(p => ({
        idFood: p.idFood,
        idDrinks: p.idDrinks,
        name: p.nombre,
        cantidad: this.qty(p),
        total: this.qty(p) * p.precioUsd,
        personas: p.personas
      }))
  );
  /** Personas que entran con las botellas elegidas (acceso General). */
  accesos = computed(() => this.lineas().reduce((suma, l) => suma + l.personas * l.cantidad, 0));
  totalEntradas = computed(() => this.selected.reduce((suma, t) => suma + t.total, 0));
  totalConsumo = computed(() => this.lineas().reduce((suma, l) => suma + l.total, 0));
  total = computed(() => this.totalEntradas() + this.totalConsumo());
  entradas = computed(() => this.selected.reduce((suma, t) => suma + t.cantidad, 0) + this.accesos());

  // ---------- Ticketera externa: aquí solo se compra consumo, con un mínimo por persona ----------
  minimoPorPersona = computed(() => this.menu()?.minimoPorPersona ?? 0);
  externa = computed(() => !!this.menu()?.ticketeraUrl || this.minimoPorPersona() > 0);
  ticketera = computed(() => ticketeraHost(this.menu()?.ticketeraUrl));
  personas = signal(1);
  /** Mínimo en USD para las personas elegidas. */
  minimo = computed(() => this.minimoPorPersona() * this.personas());
  /** Lo que falta para el mínimo, en centavos exactos (la suma en coma flotante deja 9.999999). */
  faltante = computed(() => Math.max(Math.round((this.minimo() - this.totalConsumo()) * 100) / 100, 0));
  /** Se puede seguir: hay consumo y cubre el mínimo. */
  listo = computed(() => this.lineas().length > 0 && this.faltante() === 0);
  /** Relleno de la barra, 0..100. */
  avance = computed(() => (this.minimo() ? Math.min(100, (this.totalConsumo() / this.minimo()) * 100) : 100));
  /** Bs por USD; 0 si no hay tasa: entonces los montos van solo en REF (nunca "Bs 0"). */
  tasa = computed(() => this.tasaService.tasa()?.valor ?? 0);

  ngOnInit(): void {
    this.idEvent = Number(this.route.snapshot.paramMap.get('id'));
    this.selected = (history.state?.selected as SelectedItem[]) ?? [];
    this.asientos = (history.state?.asientos as string[]) ?? [];
    // Ticketera externa: al volver desde "Tus datos" llegan las personas elegidas.
    const personas = Number(history.state?.personas);
    if (personas >= 1) this.personas.set(Math.min(Math.floor(personas), MAX_PERSONAS));
    // Al volver desde "Tus datos" llega el consumo que ya se había elegido.
    const previo = (history.state?.consumo as LineaConsumo[] | undefined) ?? [];
    this.cart.set(Object.fromEntries(previo.map(l => [l.idFood ? `f${l.idFood}` : `d${l.idDrinks}`, l.cantidad])));

    this.eventsService.getEventById(this.idEvent).subscribe({
      next: event => {
        this.name.set(event.name);
        this.wallpaper.set(eventImage(event.image1 || event.flyer));
        // Ticketera externa: no pasa por reservar, que es quien avisa de la venta cerrada antes de pagar.
        if (event.ticketeraUrl && (event.status !== 1 || (event.cierreVenta && new Date(event.cierreVenta) <= new Date()))) {
          this.messageService.add({ severity: 'warn', summary: 'Venta cerrada', detail: 'Ya no se puede asegurar consumo para este evento.' });
          this.router.navigate(['/home/event', this.idEvent], { replaceUrl: true });
        }
      }
    });

    this.eventsService.getMenu(this.idEvent).subscribe({
      next: menu => {
        // Evento sin consumo: no hay nada que elegir aquí.
        if (!menu.consumo) {
          // Ticketera externa sin consumo (solo por SQL): volver a "ticket" lo traería aquí en bucle.
          if (menu.ticketeraUrl) {
            this.router.navigate(['/home/event', this.idEvent], { replaceUrl: true });
            return;
          }
          this.continue();
          return;
        }
        this.menu.set(menu);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  private key(p: ProductoMenu) {
    return p.idFood ? `f${p.idFood}` : `d${p.idDrinks}`;
  }

  qty(p: ProductoMenu) {
    return this.cart()[this.key(p)] ?? 0;
  }

  add(p: ProductoMenu) {
    if (this.qty(p) >= MAX_POR_PRODUCTO) return;
    this.cart.update(c => ({ ...c, [this.key(p)]: this.qty(p) + 1 }));
  }

  remove(p: ProductoMenu) {
    this.cart.update(c => ({ ...c, [this.key(p)]: Math.max(this.qty(p) - 1, 0) }));
  }

  cambiarPersonas(delta: number) {
    this.personas.update(n => Math.min(Math.max(n + delta, 1), MAX_PERSONAS));
  }

  /** "Bs 1.234,56" a la tasa BCV del día, o "REF 10,00" si no hay tasa. */
  monto(usd: number): string {
    const bs = this.tasaService.bs(usd);
    return bs !== null ? `Bs ${formatNumber(bs, this.locale, '1.2-2')}` : this.ref(usd);
  }

  ref(usd: number): string {
    return `REF ${formatNumber(usd, this.locale, '1.2-2')}`;
  }

  /** Precio de un producto en Bs (null sin tasa: se muestra REF). */
  bs(usd: number): number | null {
    return this.tasaService.bs(usd);
  }

  /** Volver a entradas conservando lo elegido (ticket lo restaura del state). Con ticketera externa, al evento. */
  back() {
    if (this.externa()) {
      this.router.navigate(['/home/event', this.idEvent], { replaceUrl: true });
      return;
    }
    this.router.navigate(['/home/event', this.idEvent, 'ticket'], {
      state: { selected: this.selected, asientos: this.asientos },
      replaceUrl: true
    });
  }

  continue() {
    // Ticketera externa: sin entradas; el consumo debe cubrir el mínimo de las personas elegidas.
    if (this.externa()) {
      if (!this.listo()) {
        this.messageService.add({
          severity: 'warn',
          summary: 'Consumo mínimo',
          detail: this.faltante()
            ? `Te faltan ${this.monto(this.faltante())} para el mínimo de ${this.personas()} ${this.personas() === 1 ? 'persona' : 'personas'}.`
            : 'Agrega comida o bebida para continuar.'
        });
        return;
      }
      this.router.navigate(['/home/event', this.idEvent, 'ticket', 'checkout'], {
        state: { selected: [], consumo: this.lineas(), asientos: [], personas: this.personas() }
      });
      return;
    }

    if (!this.selected.length && this.accesos() === 0) {
      if (!this.loading()) {
        this.messageService.add({
          severity: 'warn',
          summary: 'Elige tu acceso',
          detail: 'Agrega una entrada o una botella que incluya acceso para continuar.'
        });
      } else {
        this.back();
      }
      return;
    }

    this.router.navigate(['/home/event', this.idEvent, 'ticket', 'checkout'], {
      state: { selected: this.selected, consumo: this.lineas(), asientos: this.asientos },
      replaceUrl: !this.menu()
    });
  }
}
