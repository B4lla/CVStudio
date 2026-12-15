export const catalog = {
 experience: {es:'Experiencia laboral',en:'Work experience',fields:['position','company','location','modality','dates','description','responsibilities','achievements','technologies','url']},
 internship: {es:'Prácticas',en:'Internships',fields:['position','company','location','dates','description','responsibilities','achievements','technologies','url']},
 education: {es:'Educación',en:'Education',fields:['qualification','institution','field','location','dates','description','grade','eqfLevel']},
 certification: {es:'Certificaciones',en:'Certifications',fields:['title','institution','dates','credentialId','url','description']},
 course: {es:'Cursos',en:'Courses',fields:['title','institution','dates','duration','technologies','url']},
 technicalSkill: {es:'Habilidades técnicas',en:'Technical skills',fields:['title','technologies','level','description']},
 softSkill: {es:'Habilidades personales',en:'Interpersonal skills',fields:['title','description']},
 language: {es:'Idiomas',en:'Languages',fields:['title','level','certificate','description']},
 project: {es:'Proyectos',en:'Projects',fields:['title','role','dates','description','technologies','achievements','url']},
 award: {es:'Premios y reconocimientos',en:'Awards',fields:['title','institution','dates','description']},
 volunteer: {es:'Voluntariado',en:'Volunteering',fields:['organization','role','dates','description','responsibilities','achievements']},
 publication: {es:'Publicaciones',en:'Publications',fields:['title','institution','dates','url','description']},
 event: {es:'Conferencias y eventos',en:'Conferences and events',fields:['title','role','institution','dates','description']},
 affiliation: {es:'Asociaciones',en:'Memberships',fields:['organization','role','dates','description']},
 reference: {es:'Referencias',en:'References',fields:['title','organization','role','contact','permission']},
 additional: {es:'Información adicional',en:'Additional information',fields:['title','description']},
 custom: {es:'Otros',en:'Other information',fields:['title','subtitle','dates','description','bullets','url']},
} as const;
export type Kind = keyof typeof catalog;
export type Field = typeof catalog[Kind]['fields'][number];
export const kinds = Object.keys(catalog) as Kind[];
export const fieldLabels: Record<Field,string> = {position:'Puesto',company:'Empresa',location:'Ubicación',modality:'Modalidad',dates:'Fechas',description:'Descripción',responsibilities:'Responsabilidades',achievements:'Logros',technologies:'Tecnologías / competencias',url:'URL',qualification:'Titulación',institution:'Centro / entidad',field:'Especialidad',grade:'Nota',eqfLevel:'Nivel EQF',title:'Nombre / título',credentialId:'Identificador',duration:'Duración',level:'Nivel',certificate:'Acreditación',role:'Rol',organization:'Organización',contact:'Contacto',permission:'Permiso para compartir',subtitle:'Subtítulo',bullets:'Viñetas'};
export const arrayFields = ['responsibilities','achievements','technologies','bullets'] as const;
