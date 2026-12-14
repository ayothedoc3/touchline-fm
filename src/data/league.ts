import type { PlayerData, Role, TeamData } from '../sim/types';

// Everything here is made up: the league, the clubs and the players.

export const LEAGUE = {
  name: 'Amber Coast League',
  abbr: 'ACL',
};

type Row = [name: string, number: number, role: Role, pace: number, passing: number, shooting: number, dribbling: number, tackling: number, keeping: number];

function squad(rows: Row[]): PlayerData[] {
  return rows.map(([name, number, role, pace, passing, shooting, dribbling, tackling, keeping]) => ({
    name,
    number,
    role,
    ratings: { pace, passing, shooting, dribbling, tackling, keeping },
  }));
}

// Squad order matters: GK, 4 DF, 4 MF, 2 FW start; the last 5 are the bench.
export const TEAMS: TeamData[] = [
  {
    id: 'lag',
    name: 'Lagoon City FC',
    short: 'LAG',
    colors: { shirt: '#e8b923', shorts: '#1b2a4a', keeper: '#2ecc71' },
    squad: squad([
      ['Tunde Okafor', 1, 'GK', 45, 52, 20, 30, 25, 78],
      ['Rasa Mikalauskas', 2, 'DF', 74, 62, 35, 58, 72, 10],
      ['Femi Adeyemi', 5, 'DF', 63, 58, 30, 45, 79, 10],
      ['Jonas Petraitis', 4, 'DF', 61, 60, 32, 44, 76, 10],
      ['Kola Bankole', 3, 'DF', 77, 64, 38, 61, 70, 10],
      ['Sade Oyelaran', 7, 'MF', 80, 70, 62, 76, 45, 10],
      ['Mantas Kazlauskas', 8, 'MF', 66, 79, 60, 70, 64, 10],
      ['Ike Nwachukwu', 6, 'MF', 64, 74, 55, 66, 72, 10],
      ['Dayo Alabi', 11, 'MF', 82, 68, 64, 78, 42, 10],
      ['Chidi Obi', 9, 'FW', 78, 60, 79, 72, 30, 10],
      ['Lukas Vaitkus', 10, 'FW', 75, 66, 75, 74, 32, 10],
      ['Bayo Salami', 13, 'GK', 42, 48, 18, 28, 22, 70],
      ['Tomas Rimkus', 15, 'DF', 66, 55, 30, 48, 70, 10],
      ['Ngozi Eze', 14, 'MF', 70, 68, 56, 66, 58, 10],
      ['Paulius Grigas', 16, 'MF', 72, 64, 58, 68, 50, 10],
      ['Wale Ogunleye', 19, 'FW', 80, 55, 70, 68, 28, 10],
    ]),
  },
  {
    id: 'ner',
    name: 'Neris Rovers',
    short: 'NER',
    colors: { shirt: '#1f6fd1', shorts: '#ffffff', keeper: '#f39c12' },
    squad: squad([
      ['Marius Baranauskas', 1, 'GK', 44, 55, 18, 32, 24, 76],
      ['Edvinas Stankus', 2, 'DF', 72, 60, 33, 55, 70, 10],
      ['Domas Zukauskas', 4, 'DF', 60, 56, 30, 42, 80, 10],
      ['Arnas Jankus', 5, 'DF', 62, 61, 34, 46, 75, 10],
      ['Ovie Eromosele', 3, 'DF', 79, 60, 36, 60, 68, 10],
      ['Karolis Navickas', 7, 'MF', 78, 72, 60, 74, 46, 10],
      ['Justas Lukosius', 6, 'MF', 63, 77, 52, 64, 74, 10],
      ['Emeka Duru', 8, 'MF', 68, 76, 64, 70, 60, 10],
      ['Gytis Sabonas', 11, 'MF', 80, 66, 60, 75, 44, 10],
      ['Tadas Venclovas', 9, 'FW', 70, 58, 80, 66, 34, 10],
      ['Segun Afolabi', 10, 'FW', 84, 62, 72, 77, 30, 10],
      ['Rokas Butkus', 12, 'GK', 40, 50, 16, 26, 20, 68],
      ['Vilius Kairys', 15, 'DF', 64, 54, 28, 46, 71, 10],
      ['Ignas Bartkus', 14, 'MF', 68, 70, 52, 62, 62, 10],
      ['Femi Lawal', 17, 'MF', 76, 63, 57, 70, 48, 10],
      ['Simas Adomaitis', 18, 'FW', 77, 56, 71, 67, 26, 10],
    ]),
  },
  {
    id: 'aku',
    name: 'Akure Highlanders',
    short: 'AKU',
    colors: { shirt: '#c0392b', shorts: '#111111', keeper: '#9b59b6' },
    squad: squad([
      ['Ayo Fashola', 1, 'GK', 48, 50, 20, 30, 26, 74],
      ['Gbenga Ilori', 2, 'DF', 76, 58, 34, 57, 69, 10],
      ['Yusuf Bello', 5, 'DF', 64, 54, 31, 43, 77, 10],
      ['Dapo Akinola', 4, 'DF', 60, 57, 30, 41, 74, 10],
      ['Tobi Aluko', 3, 'DF', 78, 60, 36, 60, 66, 10],
      ['Kunle Ajayi', 7, 'MF', 83, 66, 62, 79, 40, 10],
      ['Femi Olatunji', 6, 'MF', 62, 72, 50, 60, 76, 10],
      ['Bisi Oduya', 8, 'MF', 66, 75, 63, 68, 58, 10],
      ['Rotimi Agbaje', 11, 'MF', 81, 64, 61, 76, 41, 10],
      ['Seyi Adebayo', 9, 'FW', 79, 57, 77, 70, 30, 10],
      ['Muyiwa Olaniyan', 10, 'FW', 72, 65, 74, 71, 33, 10],
      ['Lekan Ige', 12, 'GK', 41, 46, 15, 25, 20, 66],
      ['Kehinde Oni', 15, 'DF', 65, 52, 29, 44, 70, 10],
      ['Taiwo Oni', 14, 'MF', 69, 66, 54, 64, 60, 10],
      ['Jide Balogun', 16, 'MF', 74, 62, 56, 69, 47, 10],
      ['Ade Ogunbiyi', 20, 'FW', 81, 52, 69, 66, 27, 10],
    ]),
  },
  {
    id: 'hta',
    name: 'Harbour Town Athletic',
    short: 'HTA',
    colors: { shirt: '#f2f2f2', shorts: '#222222', keeper: '#e67e22' },
    squad: squad([
      ['Dovydas Kriauciunas', 1, 'GK', 46, 54, 18, 30, 24, 72],
      ['Ben Achterberg', 2, 'DF', 73, 59, 32, 54, 68, 10],
      ['Ola Sorensen', 4, 'DF', 61, 58, 30, 42, 76, 10],
      ['Ugo Anene', 5, 'DF', 63, 55, 31, 45, 74, 10],
      ['Milan Varga', 3, 'DF', 75, 62, 34, 58, 67, 10],
      ['Kai Brennan', 7, 'MF', 79, 69, 58, 74, 44, 10],
      ['Ruta Dambrauskaite', 8, 'MF', 64, 78, 58, 68, 66, 10],
      ['Obinna Kalu', 6, 'MF', 66, 73, 54, 63, 73, 10],
      ['Teo Lindqvist', 11, 'MF', 78, 67, 60, 73, 43, 10],
      ['Felix Moreau', 9, 'FW', 74, 58, 76, 68, 31, 10],
      ['Danny Okoro', 10, 'FW', 80, 63, 73, 75, 29, 10],
      ['Henrik Aalto', 12, 'GK', 42, 50, 16, 26, 22, 65],
      ['Sam Whitlock', 15, 'DF', 63, 53, 29, 43, 69, 10],
      ['Nils Ekdahl', 14, 'MF', 67, 69, 52, 63, 61, 10],
      ['Ike Ume', 17, 'MF', 73, 61, 56, 68, 49, 10],
      ['Ilia Petrov', 18, 'FW', 78, 54, 70, 67, 28, 10],
    ]),
  },
];

export function findTeam(id: string | null | undefined): TeamData | undefined {
  if (!id) return undefined;
  return TEAMS.find((t) => t.id === id.toLowerCase());
}
