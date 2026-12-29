/** What people call the area around a point. */
const districts: [name: string, x: number, z: number][] = [
  ['Galle Face', 60, 330], ['Galle Face', 170, 700], ['Fort', -250, -450], ['Fort', 80, -620], ['Fort', 380, -800], ['Pettah', 720, -1150], ['Pettah', 1080, -1050], ['Hulftsdorp', 1720, -1150],
  ['Lotus Tower', 1430, -20], ['Slave Island', 560, 380], ['Slave Island', 780, 760], ['Beira Lake', 1090, 1080], ['Union Place', 1420, 860], ['Panchikawatta', 1800, -330], ['Maradana', 2060, 260],
  ['Kollupitiya', 480, 1180], ['Kollupitiya', 470, 1650], ['Kollupitiya', 700, 1780], ['Kollupitiya', 860, 2350], ['Kollupitiya', 980, 2850], ['Marine Drive', 400, 1950], ['Marine Drive', 540, 2450], ['Marine Drive', 680, 2900], ['Marine Drive', 810, 3350],
  ['Town Hall', 2060, 1225], ['Viharamahadevi Park', 1880, 1500], ['Cinnamon Gardens', 1400, 2150], ['Cinnamon Gardens', 2348, 1938], ['Cinnamon Gardens', 1950, 2200], ['Independence Square', 2517, 2524],
  ['Colombo University', 1735, 2950], ['Thummulla', 1658, 3300], ['Bambalapitiya', 1100, 3300], ['Bambalapitiya', 1060, 3700], ['Havelock Town', 1900, 3700],
]
export const districtAt = (x: number, z: number) => districts.reduce((a, b) => (Math.hypot(b[1] - x, b[2] - z) < Math.hypot(a[1] - x, a[2] - z) ? b : a))[0]
