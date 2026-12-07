import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EntradaPublica, PaymentService } from '../../@core/services/payment.service';
import { formatTime12, parseEventDate, ticketeraHost } from '../../@core/utils/event-utils';

/**
 * /entrada/<firma>: la entrada compartida por el personal (WhatsApp, impresa) a
 * clientes que no usan la web. Sin sesión: el enlace firmado es la llave.
 */
@Component({
  selector: 'app-entrada',
  imports: [DatePipe],
  templateUrl: './entrada.component.html',
  styleUrl: './entrada.component.scss'
})
export class EntradaComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private payments = inject(PaymentService);

  readonly entrada = signal<EntradaPublica | null>(null);
  readonly error = signal(false);
  readonly dia = computed(() => parseEventDate(this.entrada()?.evento.fecha));
  readonly hora = computed(() => formatTime12(this.entrada()?.evento.hora));
  /** Evento con ticketera externa: el QR es de consumo y la entrada se compra aparte. */
  readonly ticketera = computed(() => (this.entrada()?.evento.ticketeraUrl ? ticketeraHost(this.entrada()?.evento.ticketeraUrl) : null));
  readonly personas = computed(() => (this.entrada()?.entradas ?? []).reduce((s, x) => s + x.cantidad, 0));

  ngOnInit() {
    const firma = this.route.snapshot.paramMap.get('firma') ?? '';
    this.payments.entradaPublica(firma).subscribe({
      next: e => this.entrada.set(e),
      error: () => this.error.set(true)
    });
  }

  imprimir() {
    window.print();
  }
}
