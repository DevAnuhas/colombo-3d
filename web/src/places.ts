/** What people call the area around a point. */
const districts: [name: string, x: number, z: number][] = [
  ['Galle Face', 60, 330], ['Galle Face', 170, 700], ['Port City', -900, -500], ['Port City', -1500, -1100], ['Port City', -700, -1000], ['Port City', -600, -250], ['Port City Beach', -1500, 60], ['Beach Park', -1470, -75], ['Port City Beach', -2150, -300], ['Port City Marina', -680, 120], ['Fort', -250, -450], ['Fort', 80, -620], ['Fort', 380, -800], ['Pettah', 720, -1150], ['Pettah', 1080, -1050], ['Hulftsdorp', 1720, -1150],
  ['Lotus Tower', 1430, -20], ['Slave Island', 560, 380], ['Slave Island', 780, 760], ['Beira Lake', 1090, 1080], ['Union Place', 1420, 860], ['Panchikawatta', 1800, -330], ['Maradana', 2060, 260],
  ['Kollupitiya', 480, 1180], ['Kollupitiya', 470, 1650], ['Kollupitiya', 700, 1780], ['Kollupitiya', 860, 2350], ['Kollupitiya', 980, 2850], ['Marine Drive', 400, 1950], ['Marine Drive', 540, 2450], ['Marine Drive', 680, 2900], ['Marine Drive', 810, 3350],
  ['Town Hall', 2060, 1225], ['Viharamahadevi Park', 1880, 1500], ['Cinnamon Gardens', 1400, 2150], ['Cinnamon Gardens', 2348, 1938], ['Cinnamon Gardens', 1950, 2200], ['Independence Square', 2517, 2524],
  ['Colombo University', 1735, 2950], ['Thummulla', 1658, 3300], ['Bambalapitiya', 1100, 3300], ['Bambalapitiya', 1060, 3700], ['Havelock Town', 1900, 3700],
  ['Panchikawatta', 2250, -800], ['Maligawatta', 2900, -950], ['Dematagoda', 3650, -400], ['Kolonnawa', 4700, -700], ['Gothatuwa', 6000, -200], ['Maradana', 2560, 60], ['Borella', 3500, 1150], ['Borella', 3000, 700], ['Cinnamon Gardens', 2950, 1700], ['Kanatta', 3300, 2300],
  ['Rajagiriya', 5550, 1950], ['Rajagiriya', 4900, 1400], ['Welikada', 6050, 2100], ['Nawala', 5300, 3100], ['Nawala', 4950, 4300], ['Narahenpita', 3500, 3400], ['Narahenpita', 3300, 4050], ['Thimbirigasyaya', 2850, 3650],
  ['Bambalapitiya', 1350, 4350], ['Wellawatte', 1750, 5500], ['Wellawatte', 1900, 6200], ['Havelock Town', 2300, 4250], ['Kirulapone', 3500, 5250], ['Pamankada', 2850, 5700], ['Pamankada', 3000, 6300], ['Nugegoda', 5100, 5950], ['Nugegoda', 5550, 6400], ['Pagoda', 5900, 5100], ['Jubilee Post', 6150, 5650],
  ['Kohuwala', 4400, 6650], ['Kalubowila', 3250, 6850], ['Dehiwala', 2150, 7050], ['Dehiwala', 2250, 7900], ['Karagampitiya', 3050, 8450], ['Nedimala', 3900, 8500], ['Pepiliyana', 5000, 7850], ['Gangodawila', 5950, 7100],
]
export const districtAt = (x: number, z: number) => districts.reduce((a, b) => (Math.hypot(b[1] - x, b[2] - z) < Math.hypot(a[1] - x, a[2] - z) ? b : a))[0]
