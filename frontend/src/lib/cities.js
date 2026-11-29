const RAW_API = import.meta.env.VITE_API_URL || "";
export const API = /^https?:\/\/(localhost|127\.0\.0\.1):8000\/?$/i.test(RAW_API) ? "" : RAW_API;

const C = (name, lat, lon) => ({ name, lat, lon });
// Coordinates only. Every AQI value is fetched live from Open-Meteo via the backend.
export const COUNTRIES = [
  { code: "IN", name: "India", cities: [
    C("Delhi", 28.61, 77.21), C("Mumbai", 19.08, 72.88), C("Kolkata", 22.57, 88.36), C("Chennai", 13.08, 80.27),
    C("Bengaluru", 12.97, 77.59), C("Hyderabad", 17.39, 78.49), C("Pune", 18.52, 73.86), C("Ahmedabad", 23.02, 72.57),
    C("Lucknow", 26.85, 80.95), C("Jaipur", 26.91, 75.79), C("Kanpur", 26.45, 80.35), C("Patna", 25.59, 85.14),
    C("Chandigarh", 30.73, 76.78), C("Gurugram", 28.46, 77.03), C("Noida", 28.57, 77.32), C("Ghaziabad", 28.67, 77.45),
    C("Agra", 27.18, 78.01), C("Mathura", 27.49, 77.67), C("Varanasi", 25.32, 82.97), C("Amritsar", 31.63, 74.87),
    C("Surat", 21.17, 72.83), C("Nagpur", 21.15, 79.09), C("Indore", 22.72, 75.86), C("Bhopal", 23.26, 77.41),
    C("Kochi", 9.93, 76.27), C("Visakhapatnam", 17.69, 83.22), C("Guwahati", 26.14, 91.74), C("Bhubaneswar", 20.3, 85.82) ] },
  { code: "BD", name: "Bangladesh", cities: [C("Dhaka", 23.81, 90.41), C("Chittagong", 22.36, 91.78), C("Khulna", 22.85, 89.54), C("Rajshahi", 24.37, 88.6), C("Sylhet", 24.9, 91.87), C("Barisal", 22.7, 90.37), C("Rangpur", 25.75, 89.25), C("Comilla", 23.46, 91.18)] },
  { code: "NP", name: "Nepal", cities: [C("Kathmandu", 27.72, 85.32), C("Pokhara", 28.21, 83.99), C("Lalitpur", 27.67, 85.32), C("Biratnagar", 26.45, 87.28), C("Bharatpur", 27.68, 84.43), C("Birgunj", 27.01, 84.88), C("Butwal", 27.7, 83.45), C("Dharan", 26.81, 87.28)] },
  { code: "JP", name: "Japan", cities: [C("Tokyo", 35.68, 139.69), C("Osaka", 34.69, 135.5), C("Nagoya", 35.18, 136.91), C("Sapporo", 43.06, 141.35), C("Fukuoka", 33.59, 130.4), C("Kyoto", 35.01, 135.77), C("Yokohama", 35.44, 139.64), C("Hiroshima", 34.39, 132.46)] },
  { code: "AE", name: "UAE", cities: [C("Dubai", 25.2, 55.27), C("Abu Dhabi", 24.45, 54.38), C("Sharjah", 25.35, 55.42), C("Al Ain", 24.21, 55.76), C("Ajman", 25.41, 55.44), C("Ras Al Khaimah", 25.79, 55.94), C("Fujairah", 25.12, 56.33)] },
  { code: "GB", name: "United Kingdom", cities: [C("London", 51.51, -0.13), C("Manchester", 53.48, -2.24), C("Birmingham", 52.49, -1.89), C("Glasgow", 55.86, -4.25), C("Leeds", 53.8, -1.55), C("Edinburgh", 55.95, -3.19), C("Bristol", 51.45, -2.59), C("Cardiff", 51.48, -3.18)] },
  { code: "US", name: "United States", cities: [C("New York", 40.71, -74.01), C("Los Angeles", 34.05, -118.24), C("Chicago", 41.88, -87.63), C("Houston", 29.76, -95.37), C("Phoenix", 33.45, -112.07), C("Seattle", 47.61, -122.33), C("Miami", 25.76, -80.19), C("San Francisco", 37.77, -122.42)] },
  { code: "AU", name: "Australia", cities: [C("Sydney", -33.87, 151.21), C("Melbourne", -37.81, 144.96), C("Brisbane", -27.47, 153.03), C("Perth", -31.95, 115.86), C("Adelaide", -34.93, 138.6), C("Canberra", -35.28, 149.13), C("Hobart", -42.88, 147.33), C("Darwin", -12.46, 130.84)] },
  { code: "ID", name: "Indonesia", cities: [C("Jakarta", -6.21, 106.85), C("Surabaya", -7.25, 112.75), C("Bandung", -6.92, 107.61), C("Medan", 3.59, 98.67), C("Semarang", -6.97, 110.42), C("Makassar", -5.15, 119.43), C("Palembang", -2.98, 104.76), C("Denpasar", -8.65, 115.22)] },
  { code: "BR", name: "Brazil", cities: [C("São Paulo", -23.55, -46.63), C("Rio de Janeiro", -22.91, -43.17), C("Brasília", -15.79, -47.88), C("Salvador", -12.97, -38.5), C("Fortaleza", -3.73, -38.53), C("Belo Horizonte", -19.92, -43.94), C("Manaus", -3.12, -60.02), C("Curitiba", -25.43, -49.27)] },
];
export const DEFAULT_CITY = COUNTRIES[0].cities[0];
