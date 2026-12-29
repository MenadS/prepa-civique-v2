import { buildFiches, type FicheRow } from '../fiches/build';

// Version 3.1 : questions tirées des fiches officielles « Formation civique » (consultées le 29/12/2026).
// Les lignes « g » sont des mises en situation (sous-thème « situation »).
const ROWS: FicheRow[] = [
  ['f101', 'droits', 'dd-libertes', 'En combien de catégories peut-on répartir les droits fondamentaux ?',
    ['3', '2', '5', '10'],
    'Les droits fondamentaux se répartissent en 3 catégories : les droits liés à la personne humaine, les droits économiques et sociaux, et les droits dits « de troisième génération », qui sont collectifs.', 'introduction-aux-droits-fondamentaux'],
  ['f102', 'droits', 'dd-libertes', 'Lequel de ces textes garantit aussi des droits fondamentaux en France ?',
    ['La Charte des droits fondamentaux de l’Union européenne (2000)', 'Le règlement intérieur d’une entreprise', 'Le Code de la route', 'Le calendrier scolaire'],
    'Les droits fondamentaux sont inscrits dans plusieurs textes : la Déclaration de 1789, le Code civil de 1804, les Constitutions de 1946 et de 1958, la Convention européenne des droits de l’homme, la Charte des droits fondamentaux de l’Union européenne (2000) et la Charte de l’environnement.', 'introduction-aux-droits-fondamentaux'],
  ['f103', 'droits', 'dd-libertes', 'Lequel de ces droits est un droit économique et social ?',
    ['Le droit à la protection de la santé', 'La résistance à l’oppression', 'Le droit à la paix', 'La liberté de culte'],
    'Les droits économiques et sociaux garantissent des conditions de vie dignes : éducation, santé, travail, logement, sécurité sociale. Ils sont inscrits dans le Préambule de la Constitution de 1946 et ont besoin de l’intervention de l’État pour être assurés.', 'droits-economiques-sociaux-troisieme-generation'],
  ['f104', 'droits', 'dd-libertes', 'Sur quoi reposent les droits dits « de troisième génération » ?',
    ['Sur la solidarité collective : paix, environnement sain, générations futures', 'Sur le droit de propriété', 'Sur la nationalité des personnes', 'Sur la religion de chacun'],
    'Les droits de troisième génération sont fondés sur la solidarité collective et concernent toute la planète : droit à la paix, à un environnement sain, droits des générations futures, assistance humanitaire.', 'droits-economiques-sociaux-troisieme-generation'],
  ['f105', 'droits', 'dd-libertes', 'Selon le Préambule de la Constitution de 1946, l’enseignement public doit être :',
    ['Gratuit et laïque, à tous les degrés', 'Payant après l’école primaire', 'Réservé aux enfants français', 'Religieux et obligatoire'],
    'Article 13 du Préambule de 1946 : « La Nation garantit l’égal accès de l’enfant et de l’adulte à l’instruction, à la formation professionnelle et à la culture. L’organisation de l’enseignement public gratuit et laïque à tous les degrés est un devoir de l’État. »', 'droits-economiques-sociaux-troisieme-generation'],
  ['f106', 'droits', 'dd-justice', 'Lequel de ces droits fait partie des droits de la défense ?',
    ['Le droit au silence', 'Le droit de choisir son juge', 'Le droit de ne pas venir au procès sans raison', 'Le droit de connaître le jugement à l’avance'],
    'Le droit à la sûreté suppose le respect des droits de la défense : procès équitable (dans une langue que l’on comprend), présomption d’innocence, droit à un avocat, droit au silence et protection de la liberté individuelle.', 'les-droits-inherents-a-la-personne-humaine'],
  ['f107', 'droits', 'dd-libertes', 'Que permet le droit de propriété ?',
    ['De disposer librement de ses biens et d’entreprendre', 'De prendre les biens d’un voisin', 'De ne pas payer d’impôts', 'De construire n’importe où sans autorisation'],
    'Le droit de propriété, l’un des droits liés à la personne humaine, fonde la liberté de disposer de ses biens et d’entreprendre.', 'les-droits-inherents-a-la-personne-humaine'],
  ['f108', 'droits', 'dd-libertes', 'Qu’est-ce que la déchéance de nationalité ?',
    ['Une décision de l’État qui retire, dans certaines conditions, la nationalité française à une personne', 'Le choix d’une personne de voter blanc', 'La perte de son passeport', 'Le changement de nom après un mariage'],
    'La déchéance de nationalité est une décision administrative de l’État. Elle entraîne la perte des droits liés à la citoyenneté, dont le droit de vote, le passeport français et la protection diplomatique.', 'un-droit-fondamental-la-citoyennete'],
  ['f109', 'devoirs', 'dd-devoirs', 'Lequel de ces gestes protège l’environnement au quotidien ?',
    ['Privilégier les transports en commun et le vélo', 'Laisser les lumières allumées en partant', 'Jeter ses déchets dans un parc', 'Acheter des produits pour les jeter aussitôt'],
    'Toute personne a le devoir de prendre part à la préservation de l’environnement (Charte de l’environnement). Exemples : trier et réduire ses déchets, éviter le gaspillage d’aliments et d’énergie, privilégier les transports en commun et le vélo, respecter les espaces communs.', 'obligations-et-devoirs-des-personnes-residants-en-france-adopter-une-attitude-respectueuse-vis-a-vis-de-environnement'],
  ['g101', 'devoirs', 'dd-devoirs', 'Après un pique-nique dans un parc, la poubelle est pleine. Que faites-vous de vos déchets ?',
    ['Je les garde et je les jette plus tard dans une poubelle', 'Je les pose à côté de la poubelle', 'Je les laisse sur l’herbe, quelqu’un ramassera', 'Je les brûle sur place'],
    'Respecter les espaces communs et ne pas y jeter de déchets fait partie du devoir de protéger l’environnement. Jeter ses déchets en dehors des poubelles peut être puni d’une amende.', 'obligations-et-devoirs-des-personnes-residants-en-france-adopter-une-attitude-respectueuse-vis-a-vis-de-environnement'],
];

export const DD_FICHES31 = buildFiches('dd', ROWS);
