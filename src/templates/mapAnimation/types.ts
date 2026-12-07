export type MapColorTheme = 'blue' | 'red' | 'green';

export type ThemeConfig = {
  id: MapColorTheme;
  name: string;
  glowColor: string;
  outlineColor: string;
  countryFillStart: string;
  countryFillEnd: string;
  stateFillStart: string;
  stateFillEnd: string;
  nameBadgeBg: string;
  nameTextColor: string;
  roleBadgeBg: string;
  roleTextColor: string;
};

export const MAP_THEMES: Record<MapColorTheme, ThemeConfig> = {
  blue: {
    id: 'blue',
    name: 'Electric Blue (Ref 1)',
    glowColor: '#00E5FF',
    outlineColor: '#00B0FF',
    countryFillStart: 'rgba(2, 132, 199, 0.45)',
    countryFillEnd: 'rgba(3, 105, 161, 0.35)',
    stateFillStart: 'rgba(0, 229, 255, 0.85)',
    stateFillEnd: 'rgba(2, 132, 199, 0.65)',
    nameBadgeBg: '#FFE500', // Vibrant Bright Yellow
    nameTextColor: '#000000',
    roleBadgeBg: '#2D391B', // Authentic Dark Olive Green
    roleTextColor: '#EAE781', // Golden Olive Text
  },
  red: {
    id: 'red',
    name: 'Crimson Red (Ref 2)',
    glowColor: '#FF0055',
    outlineColor: '#FF1744',
    countryFillStart: 'rgba(185, 28, 28, 0.55)',
    countryFillEnd: 'rgba(127, 29, 29, 0.4)',
    stateFillStart: 'rgba(255, 0, 85, 0.85)',
    stateFillEnd: 'rgba(185, 28, 28, 0.65)',
    nameBadgeBg: '#FFE600', // Vibrant Bright Yellow
    nameTextColor: '#000000',
    roleBadgeBg: '#1E293B', // Dark Slate
    roleTextColor: '#FFFFFF',
  },
  green: {
    id: 'green',
    name: 'Emerald Green',
    glowColor: '#00FF88',
    outlineColor: '#10B981',
    countryFillStart: 'rgba(4, 120, 87, 0.55)',
    countryFillEnd: 'rgba(6, 78, 59, 0.4)',
    stateFillStart: 'rgba(0, 255, 136, 0.85)',
    stateFillEnd: 'rgba(4, 120, 87, 0.65)',
    nameBadgeBg: '#FFE500', // Vibrant Bright Yellow
    nameTextColor: '#000000',
    roleBadgeBg: '#064E3B', // Deep Green
    roleTextColor: '#FFFFFF',
  },
};

export const INDIAN_STATE_OPTIONS: Array<{ id: string; name: string; region: string }> = [
  { id: 'all-india', name: 'All-India National Overview', region: 'National' },
  { id: 'madhya-pradesh', name: 'Madhya Pradesh', region: 'Central' },
  { id: 'maharashtra', name: 'Maharashtra', region: 'West' },
  { id: 'karnataka', name: 'Karnataka', region: 'South' },
  { id: 'delhi', name: 'Delhi NCR', region: 'North' },
  { id: 'gujarat', name: 'Gujarat', region: 'West' },
  { id: 'uttar-pradesh', name: 'Uttar Pradesh', region: 'North' },
  { id: 'rajasthan', name: 'Rajasthan', region: 'North' },
  { id: 'bihar', name: 'Bihar', region: 'East' },
  { id: 'tamil-nadu', name: 'Tamil Nadu', region: 'South' },
  { id: 'west-bengal', name: 'West Bengal', region: 'East' },
  { id: 'telangana', name: 'Telangana', region: 'South' },
  { id: 'andhra-pradesh', name: 'Andhra Pradesh', region: 'South' },
  { id: 'kerala', name: 'Kerala', region: 'South' },
  { id: 'punjab', name: 'Punjab', region: 'North' },
  { id: 'haryana', name: 'Haryana', region: 'North' },
  { id: 'odisha', name: 'Odisha', region: 'East' },
  { id: 'assam', name: 'Assam', region: 'North-East' },
  { id: 'jharkhand', name: 'Jharkhand', region: 'East' },
  { id: 'chhattisgarh', name: 'Chhattisgarh', region: 'Central' },
  { id: 'jammu-and-kashmir', name: 'Jammu & Kashmir', region: 'North' },
  { id: 'himachal-pradesh', name: 'Himachal Pradesh', region: 'North' },
  { id: 'uttaranchal', name: 'Uttarakhand', region: 'North' },
  { id: 'goa', name: 'Goa', region: 'West' },
  { id: 'tripura', name: 'Tripura', region: 'North-East' },
  { id: 'manipur', name: 'Manipur', region: 'North-East' },
  { id: 'meghalaya', name: 'Meghalaya', region: 'North-East' },
  { id: 'mizoram', name: 'Mizoram', region: 'North-East' },
  { id: 'nagaland', name: 'Nagaland', region: 'North-East' },
  { id: 'sikkim', name: 'Sikkim', region: 'North-East' },
  { id: 'arunachal-pradesh', name: 'Arunachal Pradesh', region: 'North-East' },
  { id: 'chandigarh', name: 'Chandigarh', region: 'North' },
  { id: 'puducherry', name: 'Puducherry', region: 'South' },
  { id: 'andaman-and-nicobar', name: 'Andaman & Nicobar Islands', region: 'Islands' },
  { id: 'lakshadweep', name: 'Lakshadweep', region: 'Islands' },
  { id: 'dadra-and-nagar-haveli', name: 'Dadra & Nagar Haveli', region: 'West' },
  { id: 'daman-and-diu', name: 'Daman & Diu', region: 'West' },
];

export const PRESET_PEOPLE = [
  {
    name: 'Your Name',
    role: 'Your role',
    image: '/asset/map-default-person.png',
    stateId: 'all-india',
    theme: 'blue' as MapColorTheme,
  },
  {
    name: 'Sarah Chen',
    role: 'National Ambassador',
    image: '/asset/bust-ambassador.png',
    stateId: 'all-india',
    theme: 'red' as MapColorTheme,
  },
];

export const MAP_FPS = 30;
export const MAP_DURATION_FRAMES = 150; // 5.0 seconds
export const MAP_REVEAL_FRAME = 45; // 1.5 seconds

export type MapStoryProps = {
  badgeColors?: { nameBg?: string; nameText?: string; roleBg?: string; roleText?: string };
  personName?: string;
  personRole?: string;
  personImage?: string;
  stateId?: string;
  theme?: MapColorTheme;
  enableClouds?: boolean;
  enableCameraZoom?: boolean;
  enableTilt?: boolean;
  aspect?: '9:16' | '16:9';
  frame?: number;
  className?: string;
  style?: React.CSSProperties;
};
