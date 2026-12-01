// Карточки компаний до подтверждения (решение владельца 2026-12-01): открытые данные с их сайтов и yell.ge.
// Загружаются один раз (listing.service.ensureSeed); дальше правятся через API/админку. Только компании, не частные мастера.
module.exports = [
 {
  "name": "Avejis Gadatana",
  "website": "https://avejisgadatana.ge",
  "phone": "511412141",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "prices": [
    {
     "item": "movers_hour",
     "from": 40
    },
    {
     "item": "flat",
     "from": 80
    }
   ],
   "hours": "always",
   "since": 2009,
   "vehicles": [
    {
     "k": "sprinter"
    },
    {
     "k": "transit"
    },
    {
     "k": "isuzu"
    },
    {
     "k": "gazelle"
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi",
    "kutaisi",
    "georgia"
   ],
   "extras": [
    "no_lift",
    "assembly"
   ],
   "channels": [
    "whatsapp",
    "viber"
   ]
  },
  "source": "avejisgadatana.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Gadazide-BRM",
  "website": "https://gadazide-brm.ge",
  "phone": "551964040",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "prices": [
    {
     "item": "transport_only",
     "from": 30
    },
    {
     "item": "small_move",
     "from": 30,
     "to": 60
    },
    {
     "item": "van_2movers",
     "from": 80
    },
    {
     "item": "flat_1",
     "from": 80,
     "to": 150
    },
    {
     "item": "flat_2",
     "from": 150,
     "to": 300
    },
    {
     "item": "office",
     "from": 300
    }
   ],
   "hours": "always",
   "years": 8,
   "jobs": 1000,
   "areas": [
    "tbilisi_all",
    "rustavi",
    "mtskheta",
    "gori",
    "sagarejo",
    "marneuli",
    "gardabani",
    "kaspi"
   ],
   "extras": [
    "insurance",
    "no_lift",
    "weekends",
    "piano",
    "safe"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "gadazide-brm.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Pereezd GE",
  "website": "https://pereezdge.com",
  "phone": "597048630",
  "services": [
   "movers",
   "van",
   "junk"
  ],
  "facts": {
   "prices": [
    {
     "item": "minivan",
     "from": 50
    },
    {
     "item": "sprinter",
     "from": 80
    },
    {
     "item": "truck",
     "from": 150
    },
    {
     "item": "mover_person_hour",
     "from": 50
    },
    {
     "item": "junk_car",
     "from": 100
    },
    {
     "item": "flat_1",
     "from": 200
    }
   ],
   "hours": "always",
   "since": 2022,
   "vehicles": [
    {
     "k": "minivan",
     "t": 1.5
    },
    {
     "k": "truck",
     "t": 3
    },
    {
     "k": "truck",
     "t": 5
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi",
    "route_tbilisi_batumi",
    "georgia"
   ],
   "extras": [
    "packing",
    "insurance",
    "fast_start"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "pereezdge.com",
  "checked": "2026-11-21"
 },
 {
  "name": "Gadaitane",
  "website": "https://gadaitane.ge",
  "phone": "571030763",
  "services": [
   "van",
   "movers",
   "junk",
   "tow"
  ],
  "facts": {
   "prices": [
    {
     "item": "cargo",
     "from": 30
    },
    {
     "item": "furniture",
     "from": 40
    },
    {
     "item": "debris",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "rustavi",
    "batumi",
    "regions"
   ],
   "extras": [
    "evacuator"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "gadaitane.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Avejis Gadazidva",
  "website": "https://avejisgadazidva.ge",
  "phone": "599962596",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "prices": [
    {
     "item": "furniture",
     "from": 30
    }
   ],
   "hours": "always",
   "vehicles": [
    {
     "k": "sprinter"
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi",
    "regions"
   ]
  },
  "source": "avejisgadazidva.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Avejis Gadamzidavi",
  "website": "https://avejisgadamzidavi.ge",
  "phone": "599104092",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "prices": [
    {
     "item": "small_move",
     "from": 20
    }
   ],
   "areas": [
    "tbilisi_all",
    "regions"
   ],
   "extras": [
    "no_lift"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "avejisgadamzidavi.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "OnLock",
  "website": "https://onlock.ge",
  "phone": "598171350",
  "services": [
   "movers"
  ],
  "facts": {
   "prices": [
    {
     "item": "storage_month",
     "from": 70
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "extras": [
    "storage",
    "packing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "onlock.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Demontaji.ge",
  "website": "https://demontaji.ge",
  "phone": "595656580",
  "services": [
   "junk"
  ],
  "facts": {
   "prices": [
    {
     "item": "demolition_m2",
     "from": 40,
     "to": 160
    }
   ],
   "areas": [
    "tbilisi_all",
    "kutaisi",
    "batumi",
    "rustavi",
    "zugdidi"
   ],
   "extras": [
    "demolition",
    "concrete_cutting",
    "construction_waste"
   ]
  },
  "source": "demontaji.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Davitiani",
  "website": "https://davitiani.ge",
  "phone": "597064296",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "23:00"
    },
    {
     "d": "sun",
     "f": "08:00",
     "t": "22:00"
    }
   ],
   "areas": [
    "tbilisi_all",
    "tbilisi_suburbs"
   ],
   "extras": [
    "packing",
    "assembly",
    "crane_lift"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "davitiani.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Nagvis Gatana",
  "website": "https://nagvisgatana.com.ge",
  "phone": "593737384",
  "services": [
   "junk",
   "movers",
   "van"
  ],
  "facts": {
   "workers": [
    2,
    8
   ],
   "vehicles": [
    {
     "k": "truck",
     "m3": 14
    }
   ],
   "areas": [
    "tbilisi_all",
    "rustavi",
    "mtskheta"
   ],
   "extras": [
    "construction_waste",
    "crane_truck"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "nagvisgatana.com.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "25 60 60",
  "website": "https://256060.ge",
  "phone": "577256060",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "since": 1997,
   "extras": [
    "fast_start"
   ]
  },
  "source": "256060.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Movers",
  "website": "https://movers.ge",
  "phone": "501004582",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "jobs": 950,
   "areas": [
    "tbilisi_all",
    "georgia"
   ],
   "extras": [
    "same_day",
    "heavy",
    "long_distance"
   ]
  },
  "source": "movers.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Teleporti",
  "website": "https://teleporti.ge",
  "phone": "555277699",
  "services": [
   "van"
  ],
  "facts": {
   "vehicles": [
    {
     "k": "van",
     "kg": 500,
     "m3": 4.5
    },
    {
     "k": "truck",
     "kg": 1500,
     "m3": 11
    },
    {
     "k": "eurotruck"
    }
   ],
   "areas": [
    "tbilisi_all",
    "rustavi",
    "kutaisi",
    "batumi",
    "regions"
   ]
  },
  "source": "teleporti.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Furniture Shipping",
  "website": "https://furniture-shipping.ge",
  "phone": "577060394",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "hours": "always",
   "channels": [
    "whatsapp",
    "viber"
   ]
  },
  "source": "furniture-shipping.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "BoxMove",
  "website": "https://boxmove.ge",
  "phone": "555320865",
  "services": [
   "movers",
   "van"
  ],
  "facts": {
   "extras": [
    "offices"
   ],
   "vehicles": [
    {
     "k": "van"
    }
   ]
  },
  "source": "boxmove.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Gatana.ge",
  "website": "https://gatana.ge",
  "phone": "555550032",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "gatana.ge",
  "checked": "2026-11-21"
 },
 {
  "name": "Clean Company",
  "website": "https://cleancompany.ge",
  "phone": "579119191",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "cleancompany.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "Cleanservice",
  "website": "https://cleanservice.ge",
  "phone": "591484844",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "cleanservice.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "SmartCleaner",
  "website": "https://smartcleaner.ge",
  "phone": "579238468",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "smartcleaner.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "Litex Group",
  "website": "https://litex.ge",
  "phone": "595270900",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "litex.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "Ecorent",
  "website": "https://ecorent.ge",
  "phone": "500114114",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "ecorent.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "Gadazidvebi24",
  "website": "https://gadazidvebi24.ge",
  "phone": "504444221",
  "services": [
   "van",
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "gadazidvebi24.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "ნარჩენების ტრანსპორტერი",
  "website": "",
  "phone": "551983080",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "ნიკალ გრუპი",
  "website": "",
  "phone": "598292922",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "მშენსერვის ჯგუფი",
  "website": "",
  "phone": "595575777",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "ეკო სოლუშენ",
  "website": "",
  "phone": "598556545",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "გამტანერი",
  "website": "",
  "phone": "591516060",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 },
 {
  "name": "ვეისტ ნაგვის გატანა",
  "website": "",
  "phone": "551623123",
  "services": [
   "junk"
  ],
  "facts": {
   "extras": [
    "construction_waste"
   ]
  },
  "source": "yell.ge",
  "checked": "2026-12-01"
 }
];
