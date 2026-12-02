// 2026-12-02 · OSM(OpenStreetMap) 공항 배치를 바탕으로 만든 10개 공항 데이터 (x=동, z=북, 단위 m)
// 활주로 방향은 실제 진방위(true heading), 활주로 번호는 자기방위 기준입니다. ODbL 데이터.
export const AIRPORTS = [
 {
  "id": "ICN",
  "name": "인천국제공항",
  "nameEn": "Incheon International Airport",
  "icao": "RKSI",
  "city": "인천",
  "theme": "coastal",
  "towerName": "인천 타워",
  "towerFreq": "118.7",
  "origin": {
   "lat": 37.4602,
   "lon": 126.4407
  },
  "runwayOffset": -10.2,
  "runways": [
   {
    "ref": "15R/33L",
    "hdg": [
     139.8,
     319.8
    ],
    "designator": [
     "15R",
     "33L"
    ],
    "length": 3750,
    "width": 60,
    "center": [
     698.7,
     864.3
    ],
    "ils": true
   },
   {
    "ref": "16L/34R",
    "hdg": [
     149.8,
     329.8
    ],
    "designator": [
     "16L",
     "34R"
    ],
    "length": 4000,
    "width": 60,
    "center": [
     -1064.4,
     -228.1
    ],
    "ils": true
   },
   {
    "ref": "16R/34L",
    "hdg": [
     149.8,
     329.8
    ],
    "designator": [
     "16R",
     "34L"
    ],
    "length": 3750,
    "width": 60,
    "center": [
     -1330.9,
     -570.0
    ],
    "ils": true
   },
   {
    "ref": "15L/33R",
    "hdg": [
     139.8,
     319.8
    ],
    "designator": [
     "15L",
     "33R"
    ],
    "length": 3750,
    "width": 60,
    "center": [
     1037.9,
     1100.2
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제1여객터미널",
    "x": 825.9,
    "z": -1141.1,
    "length": 926.7,
    "depth": 250,
    "angle": 230.3,
    "height": 34
   },
   {
    "name": "탑승동(콘코스)",
    "x": 378.5,
    "z": -473.5,
    "length": 929.0,
    "depth": 84.8,
    "angle": 234.7,
    "height": 34
   },
   {
    "name": "제2여객터미널",
    "x": -571.6,
    "z": 867.6,
    "length": 720,
    "depth": 230,
    "angle": 50.0,
    "height": 34
   }
  ],
  "tower": [
   905.9,
   -1061.1
  ],
  "taxiways": {
   "right": "A",
   "left": "B",
   "connectors": [
    "C",
    "D",
    "E"
   ],
   "apron": "G"
  }
 },
 {
  "id": "GMP",
  "name": "김포국제공항",
  "nameEn": "Gimpo International Airport",
  "icao": "RKSS",
  "city": "서울",
  "theme": "city",
  "towerName": "김포 타워",
  "towerFreq": "118.1",
  "origin": {
   "lat": 37.5583,
   "lon": 126.7906
  },
  "runwayOffset": -4.8,
  "runways": [
   {
    "ref": "14L/32R",
    "hdg": [
     135.2,
     315.2
    ],
    "designator": [
     "14L",
     "32R"
    ],
    "length": 3600,
    "width": 45,
    "center": [
     186.6,
     102.0
    ],
    "ils": true
   },
   {
    "ref": "14R/32L",
    "hdg": [
     135.2,
     315.2
    ],
    "designator": [
     "14R",
     "32L"
    ],
    "length": 3200,
    "width": 60,
    "center": [
     -210.2,
     -10.9
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "국제선 터미널",
    "x": 906.4,
    "z": 843.2,
    "length": 611.4,
    "depth": 130.9,
    "angle": 225.0,
    "height": 22
   },
   {
    "name": "국내선 터미널",
    "x": 1107.2,
    "z": 31.1,
    "length": 615.3,
    "depth": 107.8,
    "angle": 314.8,
    "height": 22
   }
  ],
  "tower": [
   986.4,
   923.2
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D"
   ],
   "apron": "G"
  }
 },
 {
  "id": "CJU",
  "name": "제주국제공항",
  "nameEn": "Jeju International Airport",
  "icao": "RKPC",
  "city": "제주",
  "theme": "island",
  "towerName": "제주 타워",
  "towerFreq": "118.2",
  "origin": {
   "lat": 33.5104,
   "lon": 126.4914
  },
  "runwayOffset": -8.0,
  "runways": [
   {
    "ref": "07/25",
    "hdg": [
     62.0,
     242.0
    ],
    "designator": [
     "07",
     "25"
    ],
    "length": 3180,
    "width": 45,
    "center": [
     -775.2,
     -332.8
    ],
    "ils": true
   },
   {
    "ref": "13/31",
    "hdg": [
     122.0,
     302.0
    ],
    "designator": [
     "13",
     "31"
    ],
    "length": 1900,
    "width": 45,
    "center": [
     403.3,
     10.6
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "여객터미널",
    "x": 108.9,
    "z": -424.7,
    "length": 584.9,
    "depth": 163.6,
    "angle": 247.4,
    "height": 22
   }
  ],
  "tower": [
   188.9,
   -344.7
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B"
   ],
   "apron": "G"
  }
 },
 {
  "id": "PUS",
  "name": "김해국제공항",
  "nameEn": "Gimhae International Airport",
  "icao": "RKPK",
  "city": "부산",
  "theme": "coastal",
  "towerName": "김해 타워",
  "towerFreq": "118.6",
  "origin": {
   "lat": 35.1795,
   "lon": 128.9382
  },
  "runwayOffset": -6.0,
  "runways": [
   {
    "ref": "18L/36R",
    "hdg": [
     174.0,
     354.0
    ],
    "designator": [
     "18L",
     "36R"
    ],
    "length": 2743,
    "width": 46,
    "center": [
     73.4,
     250.0
    ],
    "ils": true
   },
   {
    "ref": "18R/36L",
    "hdg": [
     174.0,
     354.0
    ],
    "designator": [
     "18R",
     "36L"
    ],
    "length": 3200,
    "width": 60,
    "center": [
     -126.6,
     144.4
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "국제선 터미널",
    "x": 786.0,
    "z": -785.1,
    "length": 387.7,
    "depth": 128.7,
    "angle": 350.9,
    "height": 22
   },
   {
    "name": "국내선 터미널",
    "x": 969.4,
    "z": -1003.8,
    "length": 265.8,
    "depth": 106.9,
    "angle": 293.7,
    "height": 22
   },
   {
    "name": "국제 화물청사",
    "x": 926.3,
    "z": -64.7,
    "length": 172.7,
    "depth": 106.6,
    "angle": 329.2,
    "height": 22
   },
   {
    "name": "국내 화물터미널",
    "x": 1143.8,
    "z": -1104.1,
    "length": 104.5,
    "depth": 71.9,
    "angle": 289.5,
    "height": 22
   }
  ],
  "tower": [
   866.0,
   -705.1
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D"
   ],
   "apron": "G"
  }
 },
 {
  "id": "HND",
  "name": "도쿄 하네다 국제공항",
  "nameEn": "Tokyo Haneda Airport",
  "icao": "RJTT",
  "city": "도쿄",
  "theme": "bay",
  "towerName": "하네다 타워",
  "towerFreq": "118.1",
  "origin": {
   "lat": 35.5494,
   "lon": 139.7798
  },
  "runwayOffset": -4.5,
  "runways": [
   {
    "ref": "04/22",
    "hdg": [
     35.5,
     215.5
    ],
    "designator": [
     "04",
     "22"
    ],
    "length": 2500,
    "width": 60,
    "center": [
     -963.4,
     973.1
    ],
    "ils": true
   },
   {
    "ref": "16R/34L",
    "hdg": [
     155.5,
     335.5
    ],
    "designator": [
     "16R",
     "34L"
    ],
    "length": 3000,
    "width": 60,
    "center": [
     -101.4,
     -327.7
    ],
    "ils": true
   },
   {
    "ref": "16L/34R",
    "hdg": [
     155.5,
     335.5
    ],
    "designator": [
     "16L",
     "34R"
    ],
    "length": 3360,
    "width": 60,
    "center": [
     1460.2,
     363.1
    ],
    "ils": true
   },
   {
    "ref": "05/23",
    "hdg": [
     45.5,
     225.5
    ],
    "designator": [
     "05",
     "23"
    ],
    "length": 2500,
    "width": 60,
    "center": [
     1358.6,
     -508.5
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제2터미널",
    "x": 751.7,
    "z": 435.3,
    "length": 1372.7,
    "depth": 300,
    "angle": 328.9,
    "height": 30
   },
   {
    "name": "제3터미널",
    "x": -901.8,
    "z": -451.3,
    "length": 933.0,
    "depth": 300,
    "angle": 340.2,
    "height": 22
   },
   {
    "name": "제1터미널",
    "x": 221.2,
    "z": 173.8,
    "length": 1456.8,
    "depth": 212.6,
    "angle": 330.4,
    "height": 22
   }
  ],
  "tower": [
   357.9,
   266.6
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D",
    "E"
   ],
   "apron": "G"
  }
 },
 {
  "id": "NRT",
  "name": "나리타 국제공항",
  "nameEn": "Narita International Airport",
  "icao": "RJAA",
  "city": "도쿄",
  "theme": "country",
  "towerName": "나리타 타워",
  "towerFreq": "118.2",
  "origin": {
   "lat": 35.772,
   "lon": 140.3929
  },
  "runwayOffset": -10.4,
  "runways": [
   {
    "ref": "16R/34L",
    "hdg": [
     149.6,
     329.6
    ],
    "designator": [
     "16R",
     "34L"
    ],
    "length": 4000,
    "width": 66,
    "center": [
     -1208.7,
     -1453.7
    ],
    "ils": true
   },
   {
    "ref": "16L/34R",
    "hdg": [
     149.6,
     329.6
    ],
    "designator": [
     "16L",
     "34R"
    ],
    "length": 2500,
    "width": 60,
    "center": [
     1110.9,
     -77.4
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제1터미널",
    "x": -514.8,
    "z": -895.7,
    "length": 988.2,
    "depth": 280,
    "angle": 333.6,
    "height": 22
   },
   {
    "name": "제2터미널",
    "x": -334.2,
    "z": 102.4,
    "length": 1110.9,
    "depth": 237.9,
    "angle": 330.5,
    "height": 30
   },
   {
    "name": "제2 위성 콘코스",
    "x": -52.8,
    "z": 374.6,
    "length": 540.6,
    "depth": 123.2,
    "angle": 329.7,
    "height": 30
   },
   {
    "name": "제3터미널",
    "x": -705.2,
    "z": 704.9,
    "length": 324.0,
    "depth": 193.1,
    "angle": 316.2,
    "height": 22
   }
  ],
  "tower": [
   -642.3,
   -233.2
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D",
    "E"
   ],
   "apron": "G"
  }
 },
 {
  "id": "KIX",
  "name": "간사이 국제공항",
  "nameEn": "Kansai International Airport",
  "icao": "RJBB",
  "city": "오사카",
  "theme": "bay",
  "towerName": "간사이 타워",
  "towerFreq": "118.2",
  "origin": {
   "lat": 34.4347,
   "lon": 135.2329
  },
  "runwayOffset": -9.1,
  "runways": [
   {
    "ref": "06R/24L",
    "hdg": [
     50.9,
     230.9
    ],
    "designator": [
     "06R",
     "24L"
    ],
    "length": 3500,
    "width": 60,
    "center": [
     1021.3,
     -820.3
    ],
    "ils": true
   },
   {
    "ref": "06L/24R",
    "hdg": [
     50.9,
     230.9
    ],
    "designator": [
     "06L",
     "24R"
    ],
    "length": 4000,
    "width": 60,
    "center": [
     -901.9,
     574.5
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제1터미널",
    "x": 1078.8,
    "z": -4.0,
    "length": 1731.2,
    "depth": 196.7,
    "angle": 231.1,
    "height": 22
   },
   {
    "name": "제2터미널(국제선)",
    "x": -68.4,
    "z": 440.8,
    "length": 287.2,
    "depth": 189.4,
    "angle": 254.3,
    "height": 22
   },
   {
    "name": "제2터미널(국내선)",
    "x": -170.5,
    "z": 256.6,
    "length": 237.2,
    "depth": 123.7,
    "angle": 318.5,
    "height": 22
   }
  ],
  "tower": [
   1158.8,
   76.0
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D"
   ],
   "apron": "G"
  }
 },
 {
  "id": "HKG",
  "name": "홍콩 국제공항",
  "nameEn": "Hong Kong International Airport",
  "icao": "VHHH",
  "city": "홍콩",
  "theme": "bay",
  "towerName": "홍콩 타워",
  "towerFreq": "118.4",
  "origin": {
   "lat": 22.308,
   "lon": 113.9185
  },
  "runwayOffset": 0.8,
  "runways": [
   {
    "ref": "07C/25C",
    "hdg": [
     70.8,
     250.8
    ],
    "designator": [
     "07C",
     "25C"
    ],
    "length": 3800,
    "width": 60,
    "center": [
     -316.1,
     944.2
    ],
    "ils": true
   },
   {
    "ref": "07R/25L",
    "hdg": [
     70.8,
     250.8
    ],
    "designator": [
     "07R",
     "25L"
    ],
    "length": 3800,
    "width": 60,
    "center": [
     -245.2,
     -653.8
    ],
    "ils": true
   },
   {
    "ref": "07L/25R",
    "hdg": [
     70.8,
     250.8
    ],
    "designator": [
     "07L",
     "25R"
    ],
    "length": 3800,
    "width": 60,
    "center": [
     -2094.0,
     2067.1
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제1터미널",
    "x": 1184.8,
    "z": 662.4,
    "length": 1321.4,
    "depth": 300,
    "angle": 252.4,
    "height": 22
   },
   {
    "name": "중앙 콘코스",
    "x": -88.9,
    "z": 229.5,
    "length": 712.5,
    "depth": 105.5,
    "angle": 340.5,
    "height": 22
   },
   {
    "name": "위성 콘코스",
    "x": 1207.2,
    "z": 1019.1,
    "length": 119.2,
    "depth": 86.2,
    "angle": 340.7,
    "height": 22
   }
  ],
  "tower": [
   290.0,
   283.6
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D",
    "E"
   ],
   "apron": "G"
  }
 },
 {
  "id": "SIN",
  "name": "싱가포르 창이공항",
  "nameEn": "Singapore Changi Airport",
  "icao": "WSSS",
  "city": "싱가포르",
  "theme": "tropical",
  "towerName": "창이 타워",
  "towerFreq": "118.6",
  "origin": {
   "lat": 1.3644,
   "lon": 103.9915
  },
  "runwayOffset": 2.9,
  "runways": [
   {
    "ref": "02C/20C",
    "hdg": [
     22.9,
     202.9
    ],
    "designator": [
     "02C",
     "20C"
    ],
    "length": 4000,
    "width": 60,
    "center": [
     51.9,
     -2103.1
    ],
    "ils": true
   },
   {
    "ref": "02L/20R",
    "hdg": [
     22.9,
     202.9
    ],
    "designator": [
     "02L",
     "20R"
    ],
    "length": 4000,
    "width": 60,
    "center": [
     -781.6,
     132.3
    ],
    "ils": true
   },
   {
    "ref": "02R/20L",
    "hdg": [
     22.9,
     202.9
    ],
    "designator": [
     "02R",
     "20L"
    ],
    "length": 4000,
    "width": 60,
    "center": [
     1722.2,
     -2776.1
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제5터미널",
    "x": 428.1,
    "z": -3522.1,
    "length": 1273.9,
    "depth": 300,
    "angle": 27.2,
    "height": 22
   },
   {
    "name": "제2터미널",
    "x": -171.8,
    "z": -1226.5,
    "length": 1180.6,
    "depth": 300,
    "angle": 27.6,
    "height": 30
   },
   {
    "name": "제1터미널",
    "x": -91.0,
    "z": -193.3,
    "length": 799.7,
    "depth": 300,
    "angle": 24.4,
    "height": 22
   },
   {
    "name": "제3터미널",
    "x": -676.3,
    "z": -1104.2,
    "length": 1346.6,
    "depth": 269.5,
    "angle": 24.4,
    "height": 22
   },
   {
    "name": "제4터미널",
    "x": -833.5,
    "z": -2826.4,
    "length": 793.5,
    "depth": 193.4,
    "angle": 23.8,
    "height": 22
   }
  ],
  "tower": [
   -237.3,
   -565.6
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D",
    "E"
   ],
   "apron": "G"
  }
 },
 {
  "id": "JFK",
  "name": "존 F. 케네디 국제공항",
  "nameEn": "John F. Kennedy International Airport",
  "icao": "KJFK",
  "city": "뉴욕",
  "theme": "city",
  "towerName": "JFK 타워",
  "towerFreq": "119.1",
  "origin": {
   "lat": 40.6398,
   "lon": -73.7789
  },
  "runwayOffset": -9.2,
  "runways": [
   {
    "ref": "13R/31L",
    "hdg": [
     120.8,
     300.8
    ],
    "designator": [
     "13R",
     "31L"
    ],
    "length": 4423,
    "width": 61,
    "center": [
     -1296.4,
     -178.6
    ],
    "ils": true
   },
   {
    "ref": "04L/22R",
    "hdg": [
     30.8,
     210.8
    ],
    "designator": [
     "04L",
     "22R"
    ],
    "length": 3682,
    "width": 61,
    "center": [
     375.6,
     -389.7
    ],
    "ils": true
   },
   {
    "ref": "13L/31R",
    "hdg": [
     120.8,
     300.8
    ],
    "designator": [
     "13L",
     "31R"
    ],
    "length": 3048,
    "width": 61,
    "center": [
     215.4,
     1290.4
    ],
    "ils": true
   },
   {
    "ref": "04R/22L",
    "hdg": [
     30.8,
     210.8
    ],
    "designator": [
     "04R",
     "22L"
    ],
    "length": 2560,
    "width": 61,
    "center": [
     1376.1,
     -493.1
    ],
    "ils": true
   }
  ],
  "terminals": [
   {
    "name": "제4터미널",
    "x": -170.5,
    "z": 94.5,
    "length": 1233.3,
    "depth": 260,
    "angle": 0.8,
    "height": 22
   },
   {
    "name": "제8터미널",
    "x": -1138.4,
    "z": 936.4,
    "length": 471.0,
    "depth": 260,
    "angle": 244.3,
    "height": 22
   },
   {
    "name": "제5터미널",
    "x": 250.0,
    "z": 710.9,
    "length": 590.7,
    "depth": 260,
    "angle": 305.1,
    "height": 22
   },
   {
    "name": "제8터미널",
    "x": -1097.8,
    "z": 853.6,
    "length": 468.1,
    "depth": 260,
    "angle": 242.0,
    "height": 22
   },
   {
    "name": "제1터미널",
    "x": -1065.3,
    "z": 292.3,
    "length": 377.4,
    "depth": 260,
    "angle": 30.6,
    "height": 22
   },
   {
    "name": "제7터미널",
    "x": -324.6,
    "z": 1074.5,
    "length": 197.8,
    "depth": 169.4,
    "angle": 296.7,
    "height": 22
   }
  ],
  "tower": [
   -90.5,
   174.5
  ],
  "taxiways": {
   "right": "A",
   "left": "C",
   "connectors": [
    "B",
    "D",
    "E"
   ],
   "apron": "G"
  }
 }
];
