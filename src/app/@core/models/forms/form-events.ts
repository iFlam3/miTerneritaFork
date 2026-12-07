import { Signal, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, Validators } from "@angular/forms";

export interface FormEvent {
    name: FormControl<string>;
    description: FormControl<string>;
    date: FormControl<string>;
    time: FormControl<string>;
    room: FormControl<string>;
    capacity: FormControl<number | null>;
    flyer: FormControl<File | null>;
    image1: FormControl<File | null>;
    image2: FormControl<File | null>;
    image3: FormControl<File | null>;
    status: FormControl<number | null>;
    consumo: FormControl<number | null>;
    category: FormControl<string>;
    cierreFecha: FormControl<string>;
    cierreHora: FormControl<string>;
    /** Vacío = la web vende las entradas. Con URL: solo consumo. */
    ticketeraUrl: FormControl<string>;
}

/** URL de la ticketera externa: http(s) con dominio, p. ej. https://www.ticketmaster.com/evento. */
export const URL_TICKETERA = Validators.pattern(/^\s*https?:\/\/[^\s/?#]+\.[^\s/?#]+([/?#]\S*)?\s*$/i);

/**
 * Con ticketera externa la web solo vende consumo: mientras haya URL el switch de
 * consumo queda encendido y fijo (el back también lo fuerza). Devuelve si el
 * evento es externo. Llamar en un inicializador de campo del modal.
 */
export function seguirTicketera(form: FormGroup<FormEvent>): Signal<boolean> {
    const externa = signal(false);
    form.controls.ticketeraUrl.valueChanges.pipe(takeUntilDestroyed()).subscribe(url => {
        const si = !!url?.trim();
        if (si === externa()) return;
        externa.set(si);
        const consumo = form.controls.consumo;
        if (si) {
            consumo.setValue(1);
            consumo.disable();
        } else {
            consumo.enable();
        }
    });
    return externa.asReadonly();
}
