import { CapacidadCampoComponent } from '../../../../shared/components/capacidad-campo/capacidad-campo.component';
import { DropFilesDirective } from '../../../../shared/directives/drop-files.directive';
import { cierreVentaIso, partirCierreVenta } from '../../../../@core/utils/event-utils';
import { Component, inject, OnInit, viewChild } from '@angular/core';
import { of, switchMap } from 'rxjs';
import { EventTicketsComponent } from '../event-tickets/event-tickets.component';
import { EventPhotosComponent } from '../event-photos/event-photos.component';
import { parseEventDate } from '../../../../@core/utils/event-utils';
import { EventsService } from '../../../../@core/services/events.service';
import { CommonModule } from '@angular/common';
import { InputText } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { EditorModule } from 'primeng/editor';
import { MessageService } from 'primeng/api';
import { FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { FormEvent, seguirTicketera, URL_TICKETERA } from '../../../../@core/models/forms/form-events';
import { environment } from '../../../../../environments/environment.developer';
import { SelectModule } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';

@Component({
  selector: 'app-update-events',
  imports: [CapacidadCampoComponent, DropFilesDirective, 
    CommonModule,
    InputText,
    ButtonModule,
    EditorModule,
    ReactiveFormsModule,
    SelectModule,
    ToggleSwitch,
    FormsModule,
    EventTicketsComponent,
    EventPhotosComponent
  ],
  templateUrl: './update-events.component.html',
  styleUrl: './update-events.component.scss'
})
export class UpdateEventsComponent implements OnInit{
  private eventsService = inject(EventsService);
  private messageService = inject(MessageService);
  private fb = inject(FormBuilder);
  private dialogRef = inject(DynamicDialogRef);
  private dialogConfig = inject(DynamicDialogConfig);
  private entradas = viewChild.required(EventTicketsComponent);
  previewUrlL: string | null = null;
  event = this.dialogConfig.data.event;
  /** Las fotos de la noche se suben desde el día del evento. */
  readonly conGaleria = parseEventDate(this.event.date) <= new Date();
  apiImg = environment.apiImg;
  selectedStatus = this.event.status;
  selectedConsumo = this.event.consumo;

   status = [
    { label: 'Disponible', value: 1 },
    { label: 'No Disponible', value: 0 }
  ];

  consumo = [
    { label: 'Sí', value: 1 },
    { label: 'No', value: 0 }
  ];

  /** Tipo de evento: solo los conciertos muestran el mapa del salón. */
  /** Salones del local. */
  salones = ['Manhattan', 'Manhattan Bar', 'Salón Chicago', 'Manhattan & Lounge'];

  categorias = [
    { label: 'Evento', value: 'evento' },
    { label: 'Concierto', value: 'concierto' },
    { label: 'Fiesta', value: 'fiesta' }
  ];

  previewUrls: Record<'flyer' | 'image1' | 'image2' | 'image3', string | null> = {
    flyer: null,
    image1: null,
    image2: null,
    image3: null
  };

   private initialServerUrls: Record<'flyer' | 'image1' | 'image2' | 'image3', string | null> = {
    flyer: null,
    image1: null,
    image2: null,
    image3: null
  };

  updateEventsForm: FormGroup<FormEvent> = this.fb.group({
    name: new FormControl<string>('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    date: new FormControl('', { nonNullable: true }),
    time: new FormControl('', { nonNullable: true }),
    cierreFecha: new FormControl('', { nonNullable: true }),
    cierreHora: new FormControl('', { nonNullable: true }),
    room: new FormControl('', { nonNullable: true }),
    capacity: new FormControl<number | null>(null),
    flyer: new FormControl<File | null>(null),
    image1: new FormControl<File | null>(null),
    image2: new FormControl<File | null>(null),
    image3: new FormControl<File | null>(null),
    status: new FormControl<number | null>(1, { nonNullable: true }),
    consumo: new FormControl<number | null>(null),
    category: new FormControl<string>('evento', { nonNullable: true }),
    ticketeraUrl: new FormControl('', { nonNullable: true, validators: URL_TICKETERA })
  });

  /** Con URL de ticketera: sin entradas ni aforo, consumo encendido y fijo. */
  readonly externa = seguirTicketera(this.updateEventsForm);
  /** Para enviar '' solo si el evento tenía ticketera y se borró. */
  private readonly ticketeraInicial = (this.event.ticketeraUrl ?? '').trim();

  ngOnInit() {
    this.updateEventsForm.patchValue(this.event);
    this.updateEventsForm.patchValue(partirCierreVenta(this.event.cierreVenta));

      // inicializar previews con las imágenes que vienen del servidor (si existen)
    (Object.keys(this.previewUrls) as Array<'flyer'|'image1'|'image2'|'image3'>).forEach(key => {
      // buscar el campo en this.event. Ajusta los nombres si tu backend usa otros.
      const serverVal = (this.event as any)[key] ?? (this.event as any)[`imagen_${key}`] ?? (this.event as any)['imagen'] ?? null;
      this.initialServerUrls[key] = serverVal ?? null;
      // si hay valor del servidor, asignarlo a preview para mostrar inicialmente
      this.previewUrls[key] = serverVal ?? null;
    });
  }

  /** Fotos del evento (image2 ya no se usa: no se muestra en la web). */
  readonly fotos = [
    { key: 'flyer', label: 'Flyer', hint: 'Tarjeta del evento (4:5)' },
    { key: 'image1', label: 'Foto del evento', hint: 'Fondo del evento, la compra y la entrada' },
    { key: 'image3', label: 'Foto del carrusel', hint: 'Fondo del carrusel del inicio (horizontal)' }
  ] as const;

  cerrar() {
    this.dialogRef.close();
  }

  /** Hay una foto nueva elegida (el control guarda el nombre del archivo actual mientras no se cambie). */
  esNueva(controlName: 'flyer' | 'image1' | 'image2' | 'image3'): boolean {
    return this.updateEventsForm.get(controlName)?.value instanceof File;
  }

  getPreviewSrc(controlName: 'flyer'|'image1'|'image2'|'image3'): string | null {
    const val = this.previewUrls[controlName];
    if (!val) return null;

    if (/^(blob:|https?:\/\/)/.test(val)) {
      return val;
    }

    // tratar val como nombre/ruta relativa y concatenar con apiImg
    return `${this.apiImg}/${String(val).replace(/^\/+/, '')}`;
  }

  onFileSelect(event: any, controlName: 'flyer'|'image1'|'image2'|'image3') {
    const file: File | null = event?.target?.files && event.target.files.length > 0 ? event.target.files[0] : null;
    this.updateEventsForm.get(controlName)?.setValue(file);

    // revocar previa blob si existía
    const prev = this.previewUrls[controlName];
    if (prev && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }

    if (file instanceof File) {
      // mostrar preview del archivo recién seleccionado
      this.previewUrls[controlName] = URL.createObjectURL(file);
    } else {
      // si se canceló selección, volver al valor original del servidor (si existe)
      this.previewUrls[controlName] = this.initialServerUrls[controlName] ?? null;
    }
  }

  removeSelectedFile(controlName: 'flyer'|'image1'|'image2'|'image3') {
    // Descarta la foto nueva y vuelve a la que ya tiene el evento.
    this.updateEventsForm.get(controlName)?.setValue(null);
    const prev = this.previewUrls[controlName];
    if (prev && prev.startsWith('blob:')) {
     URL.revokeObjectURL(prev);
    }
    this.previewUrls[controlName] = this.initialServerUrls[controlName] ?? null;
  }


  ngOnDestroy(): void {
    // revocar todas las object URLs creadas
    Object.values(this.previewUrls).forEach(url => {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    });
  }

onSubmit() {
  if (this.updateEventsForm.invalid) return;

  const formValue = { ...this.updateEventsForm.value };
  const cierreVenta = cierreVentaIso(formValue.cierreFecha, formValue.cierreHora);
  delete formValue.cierreFecha;
  delete formValue.cierreHora;
  if (cierreVenta) (formValue as Record<string, unknown>)['cierreVenta'] = cierreVenta;
  // Ticketera externa: la URL, '' si se borró, o nada (un evento normal no cambia su petición).
  const url = (formValue.ticketeraUrl ?? '').trim();
  delete formValue.ticketeraUrl;
  const ticketera = url || (this.ticketeraInicial ? '' : null);
  if (url) formValue.consumo = 1;
  const fileControls = ['flyer', 'image1', 'image2', 'image3'] as const;
  const hasFiles = fileControls.some((key) => formValue[key] instanceof File);

  const toIsoDate = (value: string | null | undefined) => {
    if (!value) return null;
    const date = new Date(`${value}T00:00:00`);
    return isNaN(date.getTime()) ? null : date.toISOString();
  };

  formValue.date = toIsoDate(formValue.date) as any;
  // La hora va tal cual ("21:00" o "21:00:00"): el backend la guarda en una columna TIME.
  // Antes se armaba con la fecha ya convertida a ISO, salía inválida y la hora nunca se enviaba
  // (y convertida a UTC habría quedado 4 horas corrida).
  formValue.time = (formValue.time || null) as any;

  if (hasFiles) {
    const formData = new FormData();

    Object.entries(formValue).forEach(([key, value]) => {
      if (value instanceof File) {
        formData.append(key, value);
      } else if (value === null || value === undefined || value === '') {
        return;
      } else {
        formData.append(key, String(value));
      }
    });
    if (ticketera !== null) formData.append('ticketeraUrl', ticketera);


    this.eventsService.updateEvent(this.event.idEvents, formData).pipe(this.guardarEntradas()).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Evento actualizado correctamente'
        });
        this.dialogRef.close(true);
      },
      error: (error) => {
        console.error('Error al actualizar el evento:', error);
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: error?.error?.message ?? 'No se pudo actualizar el evento'
        });
      }
    });
  } else {
    const jsonBody: any = {
      ...formValue,
      flyer: this.initialServerUrls.flyer,
      image1: this.initialServerUrls.image1,
      image2: this.initialServerUrls.image2,
      image3: this.initialServerUrls.image3
    };

    Object.keys(jsonBody).forEach((key) => {
      if (jsonBody[key] === null || jsonBody[key] === undefined || jsonBody[key] === '') {
        delete jsonBody[key];
      }
    });
    if (ticketera !== null) jsonBody.ticketeraUrl = ticketera;


    this.eventsService.updateEventJson(this.event.idEvents, jsonBody).pipe(this.guardarEntradas()).subscribe({
      next: () => {
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Evento actualizado correctamente'
        });
        this.dialogRef.close(true);
      },
      error: (error) => {
        console.error('Error al actualizar el evento (json):', error);
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: error?.error?.message ?? 'No se pudo actualizar el evento'
        });
      }
    });
  }
}

  /** Tras guardar el evento, sus entradas (crea las que falten). Con ticketera externa no hay entradas. */
  private guardarEntradas() {
    return switchMap(() => (this.externa() ? of(null) : this.entradas().guardar(this.event.idEvents)));
  }
}
