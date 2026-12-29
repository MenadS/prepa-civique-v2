import { buildFiches, type FicheRow } from '../fiches/build';

// Version 3.1 : questions tirées des fiches officielles « Formation civique » qui n'étaient pas encore utilisées
// (consultées le 29/12/2026). Même format que ../fiches/pvr.ts ; identifiants à partir de f101 / g101.
const ROWS: FicheRow[] = [
  ['f101', 'devise-symboles', 'pvr-devise', 'Laquelle de ces libertés concerne plusieurs personnes ensemble ?',
    ['Adhérer à un syndicat pour défendre des intérêts communs', 'Avoir ou ne pas avoir de religion', 'Vivre avec la personne de son choix', 'Se déplacer sur le territoire avec son titre de séjour'],
    'Il existe deux types de libertés : celles de chaque personne (se déplacer, avoir ou non une religion, exprimer une opinion, vivre avec qui l’on veut) et celles qui concernent plusieurs personnes (se rassembler, manifester, adhérer à un syndicat).', 'la-liberte'],
  ['f102', 'devise-symboles', 'pvr-devise', 'La liberté est-elle un droit réservé à certaines personnes ?',
    ['Non, c’est un droit pour tous, quels que soient le pays d’origine, les parents ou la religion', 'Oui, elle est réservée aux personnes nées en France', 'Oui, elle est réservée aux personnes qui ont une religion', 'Oui, elle est réservée aux personnes majeures'],
    'La liberté est garantie par la Déclaration des droits de l’homme et du citoyen de 1789. C’est un droit pour tous, sans différence selon le pays d’origine, les parents, les ancêtres ou la religion. Sa seule limite : ne pas empêcher les autres d’en faire autant.', 'la-liberte'],
  ['f103', 'laicite', 'pvr-laicite', 'Quelle religion est la plus représentée en France ?',
    ['La religion catholique', 'La religion bouddhiste', 'La religion juive', 'La religion protestante'],
    'La France est un pays de diversité religieuse. La religion catholique est la plus représentée ; les communautés musulmane, juive et bouddhiste de France sont les plus importantes d’Europe. Beaucoup de personnes déclarent aussi n’avoir aucune religion.', 'definition-laicite-2'],
  ['f104', 'laicite', 'pvr-laicite', 'Que dit la fiche officielle sur la communauté musulmane de France ?',
    ['C’est la plus importante d’Europe', 'C’est la religion de l’État', 'Elle n’a pas le droit de pratiquer en public', 'C’est la plus petite communauté religieuse de France'],
    'Les communautés musulmane, juive et bouddhiste de France sont chacune les plus importantes d’Europe. Il n’y a pas de religion d’État : chacun pratique la religion de son choix, dans le respect des autres.', 'definition-laicite-2'],
  ['f105', 'laicite', 'pvr-laicite', 'Pourquoi l’école publique est-elle neutre vis-à-vis des religions ?',
    ['Pour que chaque élève puisse penser librement et construire ses propres opinions', 'Pour interdire aux familles d’avoir une religion', 'Pour que les élèves ne parlent jamais de religion entre eux', 'Pour enseigner une religion officielle'],
    'La neutralité de l’école publique permet à chaque élève de penser librement. Les élèves peuvent parler de religion entre eux, dans le respect des autres ; le prosélytisme est interdit et il n’y a pas de cours de religion.', 'la-laicite-a-ecole-1'],
  ['f106', 'laicite', 'pvr-laicite', 'Dans une école privée sous contrat avec l’État, les cours de religion sont :',
    ['Possibles, mais pas obligatoires', 'Obligatoires pour tous les élèves', 'Interdits', 'Remplacés par les cours de français'],
    'Dans les écoles privées sous contrat, l’enseignement est le même que dans les écoles publiques. Des cours de religion peuvent être proposés, mais ils ne sont pas obligatoires.', 'la-laicite-a-ecole-1'],
  ['f107', 'laicite', 'pvr-laicite', 'Dans une école publique, y a-t-il des cours de religion ?',
    ['Non, mais certains cours parlent de l’existence des religions et de leur histoire', 'Oui, un cours de religion obligatoire chaque semaine', 'Oui, le cours de la religion choisie par les parents', 'Oui, mais seulement au lycée'],
    'Il n’y a pas de cours de religion à l’école publique ; certains cours abordent l’existence de diverses religions et leur histoire. Les enseignants ne doivent pas manifester leurs convictions politiques ou religieuses.', 'la-laicite-a-ecole-1'],
  ['f108', 'laicite', 'pvr-laicite', 'Quel document réunit les règles de la laïcité à l’école ?',
    ['La charte de la laïcité à l’école', 'Le Code de la route', 'Le livret de famille', 'Le contrat de travail'],
    'La charte de la laïcité à l’école liste les règles d’application de la laïcité. Elle s’adresse aux professeurs, aux élèves et aux parents d’élèves.', 'la-laicite-a-ecole-2'],
  ['f109', 'laicite', 'pvr-laicite', 'Selon la fiche officielle, la laïcité à l’école est :',
    ['Une garantie d’égalité de traitement de tous les élèves et une condition de la fraternité', 'Une règle qui s’oppose à certaines religions', 'Une contrainte qui limite la liberté de penser', 'Une règle qui ne concerne que les professeurs'],
    'La laïcité n’est pas dirigée contre une religion : elle permet à chacun de penser, de vivre, de croire ou de ne pas croire librement. Elle garantit l’égalité de traitement des élèves et les aide à se respecter dans un esprit de fraternité.', 'la-laicite-a-ecole-2'],
];

export const PVR_FICHES31 = buildFiches('pvr', ROWS);
