import { COST_TYPES, EXCLUSIVE_RIDE_OPTIONS, RIDE_OPTIONS } from "./constants.js";

const MAX_STOPS = 5;
const MAX_NAME_LENGTH = 100;
const MAX_NOTES_LENGTH = 500;

function isValidLat(value){
    return typeof value === 'number' && value >= -90 && value <= 90;
}

function isValidLng(value){
    return typeof value === 'number' && value >= -180 && value <= 180;
}

function isValidName(value){
    return(
    typeof value === 'string' && value.trim() !== "" && value.length <= MAX_NAME_LENGTH
    );
}

export function validateRide(body){
    const{
        originName,
        originLat,
        originLng,
        destinationName,
        destinationLat,
        destinationLng,
        departureTime,
        totalSeats,
        notes,
        stops = [],
        options = [],
        costType,
    } = body;

    if(!isValidName(originName) || !isValidName(destinationName)){
        return `Kalkış ve varış noktalarının geçerli bir adı olmalıdır (maksimum ${MAX_NAME_LENGTH} karakter).`;
    }

    if(!isValidLat(originLat) || !isValidLng(originLng) || !isValidLat(destinationLat) || !isValidLng(destinationLng)){
        return "Kalkış ve varış noktalarının geçerli koordinatları olmalıdır.";
    }

    const departure = new Date(departureTime);
    if(Number.isNaN(departure.getTime())){
        return "Geçerli bir kalkış zamanı olmalıdır.";
    }
    if(departure < new Date()){
        return "Kalkış zamanı geçmişte olamaz.";
    }

    if(!Number.isInteger(totalSeats) || totalSeats < 1 || totalSeats > 7){
        return "Koltuk sayısı 1 ile 7 arasında olmalıdır.";
    }

    if(notes !== undefined && notes !=null){
        if(typeof notes !== 'string' || notes.length > MAX_NOTES_LENGTH){
            return `Notlar maksimum ${MAX_NOTES_LENGTH} karakter olmalıdır.`;
        }
    }

    if(!Array.isArray(stops) || stops.length > MAX_STOPS){
        return `Duraklar maksimum ${MAX_STOPS} adet olabilir.`;
    }

    for(const stop of stops){
        if(!isValidName(stop.name) || !isValidLat(stop.lat) || !isValidLng(stop.lng)){
            return "Duraklardan biri geçersiz bir ad veya koordinata sahip.";
        }
    }

    // Ücret durumu ilan verirken mutlaka seçilmeli (varsayılan yok).
    if(!COST_TYPES.includes(costType)){
        return "Ücret durumu seçilmeli: ücretsiz ya da ücretli (benzin + otoban/köprü).";
    }

    return validateRideOptions(options);
}

// İlan seçenekleri: liste olmalı, sadece bilinen değerler, çelişen ikisi birlikte olamaz.
export function validateRideOptions(options){
    if(!Array.isArray(options) || options.some((o) => !RIDE_OPTIONS.includes(o))){
        return `Geçerli yolculuk seçenekleri: ${RIDE_OPTIONS.join(", ")}`;
    }
    for(const group of EXCLUSIVE_RIDE_OPTIONS){
        const chosen = group.filter((o) => options.includes(o));
        if(chosen.length > 1){
            return `Şunlardan sadece biri seçilebilir: ${group.join(", ")}`;
        }
    }
    return null;
}