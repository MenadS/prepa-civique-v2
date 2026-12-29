import { buildFiches, type FicheRow } from '../fiches/build';

// Version 3.1 : questions tirées des fiches officielles « Formation civique » (consultées le 29/12/2026).
const ROWS: FicheRow[] = [
  ['f101', 'europe', 'sip-europe', 'Que symbolise le cercle d’étoiles du drapeau européen ?',
    ['L’unité, la solidarité et l’harmonie entre les peuples d’Europe', 'Les douze pays fondateurs de l’Union européenne', 'Les capitales des pays européens', 'Les douze langues officielles de l’Union'],
    'Sur un fond bleu, douze étoiles jaunes forment un cercle qui symbolise l’unité, la solidarité et l’harmonie entre les peuples d’Europe. Le drapeau est l’emblème du Conseil de l’Europe depuis 1955 et de la CEE depuis 1985.', 'les-symboles-europeens-1'],
  ['f102', 'europe', 'sip-europe', 'Qui a composé la mélodie de l’hymne européen, l’« Ode à la joie » ?',
    ['Ludwig van Beethoven', 'Wolfgang Amadeus Mozart', 'Claude Debussy', 'Frédéric Chopin'],
    'L’hymne européen est l’« Ode à la joie », une mélodie du compositeur allemand Beethoven. Il symbolise la liberté, la paix et la solidarité ; il est devenu un symbole de l’Union européenne en 1985.', 'les-symboles-europeens-1'],
  ['f103', 'europe', 'sip-europe', 'Depuis quand la devise « Unie dans la diversité » est-elle celle de l’Union européenne ?',
    ['2000', '1957', '1992', '2020'],
    'Depuis 2000, la devise de l’Union européenne est « Unie dans la diversité » : les Européens se sont rassemblés pour partager la paix et la prospérité, dans le respect de leurs cultures, traditions et langues.', 'les-symboles-europeens-2'],
  ['f104', 'europe', 'sip-europe', 'Quel est l’un des objectifs de la Journée de l’Europe ?',
    ['Rappeler les valeurs qui fondent l’Union européenne', 'Élire le président de la Commission européenne', 'Fêter la fin de la Première Guerre mondiale', 'Changer la monnaie des pays membres'],
    'Chaque 9 mai, les pays de l’Union fêtent la Journée de l’Europe, anniversaire de la déclaration Schuman de 1950. Elle rappelle les valeurs de l’Union, fait découvrir l’Europe et renforce le sentiment d’appartenance à un espace commun.', 'les-symboles-europeens-2'],
  ['f105', 'democratie-vote', 'sip-democratie', 'Lequel de ces principes fait partie de l’État de droit ?',
    ['La sécurité juridique : la loi est claire et ne change pas tout le temps', 'Le pouvoir sans limite du chef de l’État', 'L’existence d’une religion d’État', 'Des juges choisis par le Gouvernement pour chaque affaire'],
    'L’État de droit repose sur 6 principes : la primauté du droit, l’égalité devant la loi, la séparation des pouvoirs, la légalité, la sécurité juridique et une protection effective par la justice. Des juges indépendants contrôlent les autorités publiques.', 'etat-de-droit-et-separation-des-pouvoirs--presentation-de-letat-de-droit-et-principe-de-la-separation-des-pouvoirs'],
  ['f106', 'democratie-vote', 'sip-democratie', 'L’État de droit est le contraire :',
    ['De l’État arbitraire', 'De la démocratie', 'De la séparation des pouvoirs', 'De l’égalité devant la loi'],
    'Dans un État de droit, les autorités publiques agissent toujours en respectant la loi : c’est une condition de la démocratie et le contraire de l’État arbitraire. Par exemple, le droit à la sûreté protège contre les arrestations arbitraires.', 'etat-de-droit-et-separation-des-pouvoirs--presentation-de-letat-de-droit-et-principe-de-la-separation-des-pouvoirs'],
];

export const SIP_FICHES31 = buildFiches('sip', ROWS);
