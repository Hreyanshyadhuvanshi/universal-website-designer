import type { LText } from "@uwe/site-kit/schema";

/**
 * Ready-made wording of the templates and profession packs, by language (the English phrase is the key).
 * The generator fills a language from here when a text has an English version and no text of its own in that language.
 * Spanish is written in neutral, formal Spanish; a native speaker should proof-read it before a customer relies on it.
 */
export const PHRASES: Record<string, Record<string, string>> = {
  es: {
    "A clinic that takes its time": "Una clínica que se toma su tiempo",
    About: "Acerca de",
    "About us": "Sobre nosotros",
    "Agree on how and when you will receive it.": "Acuerde cómo y cuándo lo recibirá.",
    "Agree on the design, date and price before work begins.": "Acuerde el diseño, la fecha y el precio antes de empezar el trabajo.",
    "Agree on timing, scope and price before starting.": "Acuerde los plazos, el alcance y el precio antes de empezar.",
    "Areas of care": "Áreas de atención",
    "Ask about admission": "Preguntar por la admisión",
    "Call, message or visit.": "Llame, escriba o visítenos.",
    "Care that starts with listening": "Una atención que empieza escuchando",
    "Choose a favourite and send us a message.": "Elija su favorito y envíenos un mensaje.",
    "Come and see us": "Venga a vernos",
    "Comfort comes first here": "Aquí la comodidad es lo primero",
    "Common questions": "Preguntas frecuentes",
    "Confirm the details": "Confirme los detalles",
    Contact: "Contacto",
    "Contact the clinic": "Contactar con la clínica",
    "Contact us": "Contáctenos",
    "Contact us to ask about today's bakes or to place an order.": "Contáctenos para preguntar por los productos de hoy o para hacer un pedido.",
    "Contact us to discuss your requirement.": "Contáctenos para hablar de lo que necesita.",
    Courses: "Cursos",
    "Craving something?": "¿Se le antoja algo?",
    "Explain what you are looking for.": "Explique lo que está buscando.",
    "Explore our bakes": "Descubra nuestros productos de panadería",
    "For every moment": "Para cada momento",
    Gallery: "Galería",
    "Get a quotation": "Pedir un presupuesto",
    "Get in touch": "Póngase en contacto",
    "Good to know": "Conviene saber",
    "Have a question?": "¿Tiene alguna pregunta?",
    Home: "Inicio",
    "How to get started": "Cómo empezar",
    "How to order": "Cómo pedir",
    "How we can help": "Cómo podemos ayudarle",
    "How your visit works": "Cómo es su visita",
    Menu: "Menú",
    "More about us": "Más sobre nosotros",
    "Need a quotation?": "¿Necesita un presupuesto?",
    "Order now": "Pedir ahora",
    "Our approach": "Nuestro enfoque",
    "Our bakes": "Nuestra panadería",
    "Our collection": "Nuestra colección",
    "Our story": "Nuestra historia",
    "Our team": "Nuestro equipo",
    "Pick your favourite": "Elija su favorito",
    "Planning a celebration?": "¿Está organizando una celebración?",
    "Practice areas and services": "Áreas de trabajo y servicios",
    Products: "Productos",
    Properties: "Inmuebles",
    "Receive your order": "Reciba su pedido",
    "Request a cake": "Pedir una tarta",
    "Request a quotation": "Solicitar un presupuesto",
    "Request a visit": "Solicitar una visita",
    "Rooms and services": "Habitaciones y servicios",
    "See all": "Ver todo",
    "See our bakes": "Ver nuestra panadería",
    "Send us a message with what you would like.": "Envíenos un mensaje con lo que desea.",
    "Send us your idea and we will talk it through with you.": "Envíenos su idea y la comentaremos con usted.",
    Services: "Servicios",
    "Services and prices": "Servicios y precios",
    "Share your idea": "Comparta su idea",
    "Share your requirement": "Cuéntenos lo que necesita",
    "Signature bakes": "Especialidades de la casa",
    "Something sweet in mind?": "¿Tiene algo dulce en mente?",
    "Tell us the occasion, size and flavour you have in mind.": "Díganos la ocasión, el tamaño y el sabor que tiene en mente.",
    "Tell us what you would like and we will get back to you.": "Díganos lo que desea y le responderemos.",
    "The people you will meet": "Las personas que conocerá",
    "Treatments and services": "Tratamientos y servicios",
    "View services": "Ver servicios",
    "Visit the store": "Visite la tienda",
    "What goes into it": "Qué lleva",
    "What people say": "Lo que dice la gente",
    "What to expect when you visit": "Qué esperar de su visita",
    "What we do": "Lo que hacemos",
    WhatsApp: "WhatsApp",
    "Who we are": "Quiénes somos",
    "Request appointment": "Solicitar cita",
    Appointment: "Cita",
    "Request an appointment": "Solicitar una cita",
    "Book appointment": "Reservar cita",
    "Book an appointment": "Reservar una cita",
    "Request a table": "Solicitar una mesa",
    Reservation: "Reserva",
    "Party or large order": "Fiesta o pedido grande",
    "Admission enquiry": "Consulta de admisión",
    Admission: "Admisión",
    Batches: "Grupos",
    "Enquire about a date": "Consultar una fecha",
    Enquire: "Consultar",
    Work: "Trabajos",
    "Our work": "Nuestros trabajos",
    "Selected work": "Trabajos destacados",
    "Membership plans": "Planes de membresía",
    "Class timetable": "Horario de clases",
    "Order request": "Solicitud de pedido",
    Order: "Pedido",
    "Send an order request": "Enviar una solicitud de pedido",
    "Request a pick-up": "Solicitar una recogida",
    Request: "Solicitud",
    "Areas we serve": "Zonas en las que trabajamos",
    "Start an enquiry": "Iniciar una consulta",
    "Tell us about your project": "Cuéntenos sobre su proyecto",
    "Request a consultation": "Solicitar una consulta",
    Consultation: "Consulta",
    "Documents to keep ready": "Documentos que debe tener preparados",
    "Site visit": "Visita al inmueble",
    Projects: "Proyectos",
    "Request a site visit": "Solicitar una visita",
    "Want to see a property?": "¿Quiere ver un inmueble?",
    "Product enquiry": "Consulta de producto",
    "Ask about a product": "Preguntar por un producto",
    Packages: "Paquetes",
    "Booking request": "Solicitud de reserva",
    Rooms: "Habitaciones",
    Booking: "Reserva",
    "Send a booking request": "Enviar una solicitud de reserva",
    "Ride request": "Solicitud de traslado",
    "Cars and services": "Coches y servicios",
    Ride: "Traslado",
    "Send a ride request": "Enviar una solicitud de traslado",
    "Trip request": "Solicitud de viaje",
    "Tour packages": "Paquetes turísticos",
    "Plan a trip": "Planificar un viaje",
    "Send a trip request": "Enviar una solicitud de viaje",
    "Request a service": "Solicitar un servicio",
  },
};

const plain = (value: unknown): value is Record<string, string> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Gives every text of the template that has an English version a version in each wanted language, where a ready-made phrase exists.
 * Anything without a ready-made phrase stays as it is: the quality check lists it as missing.
 */
export function fillPhrases<T>(value: T, languages: string[]): T {
  const wanted = languages.filter((code) => PHRASES[code]);
  if (!wanted.length) return value;
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!plain(node)) return node;
    const keys = Object.keys(node);
    if (typeof node.en === "string" && keys.every((key) => /^[a-z]{2}$/.test(key) && typeof node[key] === "string")) {
      const filled: Record<string, string> = { ...node };
      for (const code of wanted) if (!filled[code]) filled[code] = (PHRASES[code] as Record<string, string>)[node.en] ?? "";
      return Object.fromEntries(Object.entries(filled).filter(([, text]) => text !== "")) as LText;
    }
    return Object.fromEntries(keys.map((key) => [key, walk(node[key])]));
  };
  return walk(value) as T;
}
