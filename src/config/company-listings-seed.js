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
 },
 {
  "name": "Elwork",
  "website": "https://elwork.ge",
  "phone": "555453366",
  "services": [],
  "facts": {
   "extras": [
    "electrical"
   ]
  },
  "source": "elwork.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Labex Electric",
  "website": "https://labexelectric.ge",
  "phone": "511107047",
  "services": [],
  "facts": {
   "extras": [
    "electrical"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "labexelectric.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Mister Master",
  "website": "https://mrmaster.ge",
  "phone": "322404404",
  "services": [
   "svc_ddf01aac1746",
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "electrical",
    "heating",
    "plumbing",
    "renovation"
   ]
  },
  "source": "mrmaster.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "NeoFix",
  "website": "https://neofix.ge",
  "phone": "555262662",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "heating",
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "neofix.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Smartplumber",
  "website": "https://smartplumber.ge",
  "phone": "571112671",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "smartplumber.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Kanalizaciis Gawmenda",
  "website": "https://kanalizaciisgawmenda.com.ge",
  "phone": "555464250",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "plumbing"
   ]
  },
  "source": "kanalizaciisgawmenda.com.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Chalicha",
  "website": "https://chalichaservice.ge",
  "phone": "568212510",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "chalichaservice.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Santexniki.ge",
  "website": "https://santexniki.ge",
  "phone": "593504252",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "plumbing"
   ]
  },
  "source": "santexniki.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Handymen Georgia",
  "website": "https://handymen.ge",
  "phone": "500050100",
  "services": [
   "svc_ddf01aac1746"
  ],
  "facts": {
   "extras": [
    "heating",
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "handymen.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Sky Group",
  "website": "https://skygroup.ge",
  "phone": "322205220",
  "services": [],
  "facts": {
   "extras": [
    "electrical",
    "heating"
   ]
  },
  "source": "skygroup.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Mshenoveli",
  "website": "https://mshenoveli.ge",
  "phone": "577190109",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "mshenoveli.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Construction Georgia",
  "website": "https://constructiongeorgia.ge",
  "phone": "511524378",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "constructiongeorgia.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Five Points Construction",
  "website": "https://fivepoints.ge",
  "phone": "599915050",
  "services": [],
  "facts": {
   "extras": [
    "finishing"
   ]
  },
  "source": "fivepoints.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Gorgia",
  "website": "https://gorgia.ge",
  "phone": "595239404",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "doors_windows",
    "electrical_goods",
    "metal",
    "paints",
    "plumbing_goods",
    "tools"
   ]
  },
  "source": "gorgia.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Domino",
  "website": "https://domino.com.ge",
  "phone": "322505050",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "doors_windows",
    "electrical_goods",
    "flooring",
    "metal",
    "paints",
    "plumbing_goods",
    "tiles_goods",
    "tools"
   ]
  },
  "source": "domino.com.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Nova",
  "website": "https://nova.ge",
  "phone": "568893322",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "electrical_goods",
    "paints",
    "plumbing_goods",
    "tiles_goods",
    "tools"
   ]
  },
  "source": "nova.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Ideal",
  "website": "https://ideal.ge",
  "phone": "597790000",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "flooring",
    "plumbing_goods",
    "tiles_goods"
   ]
  },
  "source": "ideal.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Rako",
  "website": "https://rako.ge",
  "phone": "599948421",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "rako.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Bautech",
  "website": "https://bautech.ge",
  "phone": "577989600",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "paints"
   ]
  },
  "source": "bautech.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Kshop Knauf",
  "website": "https://kshop.ge",
  "phone": "577314160",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "paints"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "kshop.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Eurometal",
  "website": "https://eurometal.ge",
  "phone": "571901010",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "metal"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "eurometal.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Premier Market",
  "website": "https://premiermarket.ge",
  "phone": "322054141",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "paints"
   ]
  },
  "source": "premiermarket.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Eurosteel",
  "website": "https://eurosteel.ge",
  "phone": "591325454",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "metal"
   ]
  },
  "source": "eurosteel.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Poladis Sakhli",
  "website": "https://poladissakhli.ge",
  "phone": "514333322",
  "services": [],
  "facts": {
   "extras": [
    "metal"
   ]
  },
  "source": "poladissakhli.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Caucas Metal",
  "website": "https://caucasmetal.ge",
  "phone": "551222356",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "metal"
   ]
  },
  "source": "caucasmetal.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Kolkhi Group",
  "website": "https://kolkhigroup.ge",
  "phone": "322341414",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "kolkhigroup.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Baraka 2010",
  "website": "https://santeqnika.com.ge",
  "phone": "577981110",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "plumbing_goods",
    "tiles_goods"
   ]
  },
  "source": "santeqnika.com.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Espano",
  "website": "https://espano.ge",
  "phone": "",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "flooring",
    "plumbing_goods",
    "tiles_goods",
    "tools"
   ]
  },
  "source": "espano.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "El Decor",
  "website": "https://eldecor.ge",
  "phone": "511555959",
  "services": [],
  "facts": {
   "extras": [
    "tiles_goods"
   ]
  },
  "source": "eldecor.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "AMTile",
  "website": "https://amtile.ge",
  "phone": "592441926",
  "services": [],
  "facts": {
   "extras": [
    "tiles_goods"
   ]
  },
  "source": "amtile.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Tikkurila",
  "website": "https://danika-tikkurila.ge",
  "phone": "577152527",
  "services": [],
  "facts": {
   "extras": [
    "paints"
   ]
  },
  "source": "danika-tikkurila.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Bauflexy",
  "website": "https://bauflexy.ge",
  "phone": "599101166",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "bauflexy.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Germanuli Sakhli",
  "website": "https://flooring.ge",
  "phone": "322945608",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows",
    "flooring"
   ]
  },
  "source": "flooring.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Parketi 4",
  "website": "https://parketi4.ge",
  "phone": "599393244",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ]
  },
  "source": "parketi4.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Parketi N1",
  "website": "https://parketin1.ge",
  "phone": "596488848",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ]
  },
  "source": "parketin1.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Yaprak Parke",
  "website": "https://yaprakparke.ge",
  "phone": "514161616",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ]
  },
  "source": "yaprakparke.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Parquet Gallery",
  "website": "https://parquetgallery.ge",
  "phone": "551818586",
  "services": [],
  "facts": {
   "extras": [
    "building_materials",
    "flooring"
   ]
  },
  "source": "parquetgallery.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Dani",
  "website": "https://dani.ge",
  "phone": "322227575",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ]
  },
  "source": "dani.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Ecowood",
  "website": "https://ecowood.ge",
  "phone": "571204040",
  "services": [],
  "facts": {
   "extras": [
    "flooring",
    "paints",
    "timber"
   ]
  },
  "source": "ecowood.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Evrovagonka",
  "website": "https://evrovagonka.ge",
  "phone": "574032020",
  "services": [],
  "facts": {
   "extras": [
    "paints",
    "timber"
   ]
  },
  "source": "evrovagonka.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Master Tools",
  "website": "https://mastertools-ge.com",
  "phone": "595565544",
  "services": [],
  "facts": {
   "extras": [
    "paints",
    "tools"
   ]
  },
  "source": "mastertools-ge.com",
  "checked": "2026-12-02"
 },
 {
  "name": "Ronix Tools",
  "website": "https://ronixtools.ge",
  "phone": "579504504",
  "services": [],
  "facts": {
   "extras": [
    "electrical_goods",
    "tools"
   ]
  },
  "source": "ronixtools.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "ProPer",
  "website": "https://yato.ge",
  "phone": "322421881",
  "services": [],
  "facts": {
   "extras": [
    "electrical_goods",
    "tools"
   ]
  },
  "source": "yato.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "220.ge",
  "website": "https://220.ge",
  "phone": "552220220",
  "services": [],
  "facts": {
   "extras": [
    "electrical_goods"
   ]
  },
  "source": "220.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Geoelectron",
  "website": "https://geoelectron.ge",
  "phone": "591019109",
  "services": [],
  "facts": {
   "extras": [
    "electrical_goods"
   ]
  },
  "source": "geoelectron.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "UBG",
  "website": "https://ubg.ge",
  "phone": "579482323",
  "services": [],
  "facts": {
   "extras": [
    "electrical_goods",
    "tools"
   ]
  },
  "source": "ubg.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Georgina",
  "website": "https://locks.ge",
  "phone": "557410958",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ]
  },
  "source": "locks.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Fanjara",
  "website": "https://fanjara.ge",
  "phone": "599925879",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ]
  },
  "source": "fanjara.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Karfanjara",
  "website": "https://karfanjara.ge",
  "phone": "599181879",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "karfanjara.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Archline",
  "website": "https://archline.ge",
  "phone": "511107479",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ]
  },
  "source": "archline.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "LGG",
  "website": "https://lgg.ge",
  "phone": "591088202",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ]
  },
  "source": "lgg.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Dio",
  "website": "https://dio.ge",
  "phone": "",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ]
  },
  "source": "dio.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Sibel",
  "website": "https://sibel.ge",
  "phone": "599076071",
  "services": [],
  "facts": {
   "extras": [
    "plumbing_goods"
   ]
  },
  "source": "sibel.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Armatura",
  "website": "https://armatura.ge",
  "phone": "557802802",
  "services": [],
  "facts": {
   "extras": [
    "metal"
   ]
  },
  "source": "armatura.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Geometria",
  "website": "https://geometria.ge",
  "phone": "500508282",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "prices": [
    {
     "item": "renovation_cosmetic_m2",
     "from": 190
    },
    {
     "item": "renovation_capital_m2",
     "from": 340
    },
    {
     "item": "renovation_design_m2",
     "from": 430
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "geometria.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Metrix",
  "website": "https://metrix.ge",
  "phone": "592104040",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2018
  },
  "source": "metrix.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "KeRemont",
  "website": "https://keremont.ge",
  "phone": "557971000",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ]
  },
  "source": "keremont.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Remonta.ge",
  "website": "https://remonta.ge",
  "phone": "511262266",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ]
  },
  "source": "remonta.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Easy Tbilisi",
  "website": "https://easy-tbilisi.ge",
  "phone": "598780857",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2018,
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "20:00"
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "easy-tbilisi.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "TrueHomeBuild",
  "website": "https://truehomebuild.com",
  "phone": "599514950",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2016,
   "prices": [
    {
     "item": "renovation_cosmetic_m2",
     "from": 148
    },
    {
     "item": "renovation_capital_m2",
     "from": 310
    },
    {
     "item": "renovation_design_m2",
     "from": 462
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "truehomebuild.com",
  "checked": "2026-12-02"
 },
 {
  "name": "EvoSpace",
  "website": "https://evospace.ge",
  "phone": "595830088",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ]
  },
  "source": "evospace.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "KPI Studios",
  "website": "https://kpistudios.com",
  "phone": "598800198",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2017,
   "hours": [
    {
     "d": "mon-fri",
     "f": "10:00",
     "t": "19:00"
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "kpistudios.com",
  "checked": "2026-12-02"
 },
 {
  "name": "GeoRenovate",
  "website": "https://georenovate.com",
  "phone": "599988293",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "georenovate.com",
  "checked": "2026-12-02"
 },
 {
  "name": "Green Color",
  "website": "https://greencolor.ge",
  "phone": "597615858",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2019,
   "channels": [
    "whatsapp"
   ]
  },
  "source": "greencolor.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "PB Services",
  "website": "https://pbservices.ge",
  "phone": "599654454",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "pbservices.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Gamiremonte",
  "website": "https://gamiremonte.ge",
  "phone": "599514770",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "10:00",
     "t": "19:00"
    }
   ]
  },
  "source": "gamiremonte.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "My New Home",
  "website": "https://mynewhome.ge",
  "phone": "598171322",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "mynewhome.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Remonté",
  "website": "https://remonte.ge",
  "phone": "599881106",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "08:00",
     "t": "17:30"
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "remonte.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "OBRA.ge",
  "website": "https://obra.ge",
  "phone": "511260215",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "obra.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Rinox",
  "website": "https://rinox.ge",
  "phone": "591800600",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ]
  },
  "source": "rinox.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Remodel",
  "website": "https://remodel.ge",
  "phone": "551092344",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2019
  },
  "source": "remodel.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Remontali",
  "website": "https://remontali.ge",
  "phone": "599353016",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2008
  },
  "source": "remontali.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Grenova",
  "website": "https://grenova.ge",
  "phone": "557102277",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2020,
   "channels": [
    "whatsapp"
   ]
  },
  "source": "grenova.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Vertical Group",
  "website": "https://vgroup.ge",
  "phone": "566993355",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "since": 2015
  },
  "source": "vgroup.ge",
  "checked": "2026-12-02"
 },
 {
  "name": "Megobroba Factory",
  "website": "https://factorymegobroba.ge",
  "phone": "322152040",
  "services": [],
  "facts": {
   "extras": [
    "doors_windows"
   ],
   "since": 2005
  },
  "source": "facebook.com/factorymegobroba, factorymegobroba.ge",
  "checked": "2026-12-05"
 },
 {
  "name": "Loft Style Georgia",
  "phone": "511715571",
  "services": [
   "svc_cab27219d964"
  ],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ]
  },
  "source": "facebook.com/profile.php?id=61587916652861",
  "checked": "2026-12-05"
 },
 {
  "name": "Samsheneblo Masalebi",
  "phone": "501001815",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "facebook.com/profile.php?id=61554880050425",
  "checked": "2026-12-05"
 },
 {
  "name": "Tabo Group",
  "website": "https://tabogroup.ge",
  "phone": "557747449",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ],
   "since": 2009,
   "channels": [
    "whatsapp"
   ]
  },
  "source": "facebook.com/tabogroupp, tabogroup.ge",
  "checked": "2026-12-05"
 },
 {
  "name": "WELT",
  "website": "https://welt.ge",
  "phone": "322804480",
  "services": [],
  "facts": {
   "extras": [
    "ventilation",
    "aircon",
    "heating",
    "plumbing_goods",
    "electrical_goods"
   ],
   "hours": [
    {
     "d": "mon-fri",
     "f": "10:00",
     "t": "19:00"
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "facebook.com/weltmep, welt.ge",
  "checked": "2026-12-05"
 },
 {
  "name": "MagiFan",
  "website": "https://magifan.ge",
  "phone": "591992502",
  "services": [],
  "facts": {
   "extras": [
    "ventilation"
   ]
  },
  "source": "facebook.com/magifan.llc, magifan.ge",
  "checked": "2026-12-05"
 },
 {
  "name": "Coldmetal",
  "website": "https://coldmetal.ge",
  "phone": "555110255",
  "services": [],
  "facts": {
   "extras": [
    "ventilation"
   ],
   "since": 2023,
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "18:00"
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "facebook.com/cold.metal1, coldmetal.ge",
  "checked": "2026-12-05"
 },
 {
  "name": "Bona Georgia",
  "website": "https://bona.com.ge",
  "phone": "599237099",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ]
  },
  "source": "facebook.com/Bonageorgia, instagram.com/bona.georgia, bona.com.ge",
  "checked": "2026-12-06"
 },
 {
  "name": "Sakhli Furniture",
  "website": "https://sakhli7.ge",
  "phone": "596072200",
  "services": [],
  "facts": {
   "extras": [
    "furniture_made"
   ]
  },
  "source": "facebook.com/profile.php?id=61573648421194, instagram.com/sakhli_furniture, sakhli7.ge",
  "checked": "2026-12-06"
 },
 {
  "name": "Thermolit",
  "website": "https://thermolit.ge",
  "phone": "555116222",
  "services": [],
  "facts": {
   "extras": [
    "paints",
    "building_materials"
   ]
  },
  "source": "facebook.com/profile.php?id=61556137507264, thermolit.ge",
  "checked": "2026-12-06"
 },
 {
  "name": "Janitor",
  "website": "https://janitor.ge",
  "phone": "591702960",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair"
   ]
  },
  "source": "janitor.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "DMProClean",
  "website": "https://dmproclean.ge",
  "phone": "557916685",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_daily",
     "from": 89
    },
    {
     "item": "cleaning_general",
     "from": 169
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "dmproclean.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Geo Cleaning",
  "website": "https://geo-cleaning.com",
  "phone": "599554385",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "geo-cleaning.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Greeny",
  "website": "https://greeny-home.com",
  "phone": "511455622",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "greeny-home.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Helpers City",
  "website": "https://helperscity.com",
  "phone": "597002159",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_daily",
     "from": 99
    }
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "10:00",
     "t": "20:00"
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "helperscity.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Helpy",
  "website": "https://helpy.ge",
  "phone": "579601010",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_daily",
     "from": 90
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "helpy.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Hcleaner",
  "website": "https://hcleaner.ge",
  "phone": "598870589",
  "services": [],
  "facts": {
   "since": 2017,
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "hcleaner.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Sparkle",
  "website": "https://sparkle.ge",
  "phone": "550502813",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "sparkle.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Metla Cleaning",
  "website": "https://metlacleaning.ge",
  "phone": "511246075",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_m2",
     "from": 3
    },
    {
     "item": "dry_cleaning",
     "from": 120
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "metlacleaning.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Extra Clean",
  "website": "https://extraclean.ge",
  "phone": "557325608",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "dry_cleaning",
     "from": 80
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "extraclean.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Keep Clean",
  "website": "https://keepclean.ge",
  "phone": "557712111",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "19:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ]
  },
  "source": "keepclean.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Sofa Clean Expert",
  "website": "https://cleanandclean.tilda.ws",
  "phone": "500505869",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "20:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "dry_cleaning"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "cleanandclean.tilda.ws",
  "checked": "2026-12-07"
 },
 {
  "name": "Cleaning Rustavi",
  "website": "https://cleanings.ge",
  "phone": "551250676",
  "services": [],
  "facts": {
   "areas": [
    "rustavi"
   ],
   "extras": [
    "cleaning",
    "dry_cleaning"
   ]
  },
  "source": "cleanings.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Fresh Space",
  "website": "https://freshspace.ge",
  "phone": "511141439",
  "services": [],
  "facts": {
   "since": 2021,
   "areas": [
    "tbilisi_all",
    "regions"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning",
    "construction_waste"
   ]
  },
  "source": "freshspace.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Cleanways",
  "website": "https://cleanways.ge",
  "phone": "568441158",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_general",
     "from": 150
    },
    {
     "item": "dry_cleaning",
     "from": 80
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair",
    "dry_cleaning"
   ]
  },
  "source": "cleanways.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Tidy Batumi",
  "website": "https://tidycity.ge",
  "phone": "599745958",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "cleaning_m2",
     "from": 4
    },
    {
     "item": "cleaning_repair_m2",
     "from": 6
    }
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "22:00"
    }
   ],
   "areas": [
    "batumi"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "tidycity.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Clean Corner",
  "website": "https://cleancorner.ge",
  "phone": "557314080",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning"
   ]
  },
  "source": "facebook.com/cleancorner.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Cleaning Service",
  "phone": "571046913",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning",
    "cleaning_repair"
   ]
  },
  "source": "facebook.com (страница Cleaning Service)",
  "checked": "2026-12-07"
 },
 {
  "name": "Clean House Plus",
  "phone": "557314696",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "cleaning"
   ]
  },
  "source": "facebook.com (страница Clean house plus)",
  "checked": "2026-12-07"
 },
 {
  "name": "Evakuatori.ge",
  "website": "https://evakuatori.ge",
  "phone": "558303030",
  "services": [
   "tow"
  ],
  "facts": {
   "prices": [
    {
     "item": "tow_city",
     "from": 30
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "georgia"
   ],
   "extras": [
    "evacuator"
   ]
  },
  "source": "evakuatori.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Evakuatorebi.ge",
  "website": "https://evakuatorebi.ge",
  "phone": "557637637",
  "services": [
   "tow"
  ],
  "facts": {
   "prices": [
    {
     "item": "tow_city",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "evacuator"
   ]
  },
  "source": "evakuatorebi.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Bagrat Motors",
  "website": "https://bagratmotors.ge",
  "phone": "514908090",
  "services": [
   "tow"
  ],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "evacuator"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "bagratmotors.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Momakitxe Evakuatori",
  "website": "https://momakitxe.ge",
  "phone": "568808353",
  "services": [
   "tow"
  ],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "batumi",
    "kutaisi",
    "rustavi",
    "georgia"
   ],
   "extras": [
    "evacuator"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "momakitxe.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Juba",
  "website": "https://juba.ge",
  "phone": "322700000",
  "services": [
   "tow"
  ],
  "facts": {
   "since": 2005,
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "evacuator"
   ]
  },
  "source": "juba.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Malo Group",
  "website": "https://malo.ge",
  "phone": "599587000",
  "services": [
   "tow"
  ],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "regions"
   ],
   "extras": [
    "evacuator"
   ]
  },
  "source": "malo.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Kvabis Sheketeba",
  "website": "https://kvabis-sheketeba.ge",
  "phone": "599871886",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "heating_diag",
     "from": 50
    }
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "10:00",
     "t": "20:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "kvabis-sheketeba.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "HomeService",
  "website": "https://homeservice.ge",
  "phone": "598872277",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating",
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "homeservice.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "MastersCity",
  "website": "https://masterscity.ge",
  "phone": "511242461",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating",
    "aircon"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "masterscity.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Service at Home",
  "website": "https://servisathome.com",
  "phone": "571115566",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all",
    "batumi",
    "kutaisi",
    "rustavi"
   ],
   "extras": [
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "servisathome.com",
  "checked": "2026-12-07"
 },
 {
  "name": "TboService",
  "website": "https://tboservice.ge",
  "phone": "593557988",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "tboservice.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "CityHandyman",
  "website": "https://cityhandyman.ge",
  "phone": "558492464",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "furniture_assembly",
     "from": 100
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "assembly",
    "electrical",
    "plumbing",
    "aircon"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "cityhandyman.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Profi Masters",
  "website": "https://profimasters.com",
  "phone": "500900107",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "furniture_assembly",
     "from": 35
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "assembly",
    "plumbing",
    "renovation"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "profimasters.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Santech.ge",
  "website": "https://santech.ge",
  "phone": "322151531",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "plumber_call",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "santech.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Santech Service",
  "website": "https://santechservice.ge",
  "phone": "558555926",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "plumbing_job",
     "from": 25
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing"
   ]
  },
  "source": "santechservice.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Plumby",
  "website": "https://plumby.ge",
  "phone": "555667799",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "plumby.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Plumbers.ge",
  "website": "https://plumbers.ge",
  "phone": "599496030",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing"
   ]
  },
  "source": "plumbers.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Geopg",
  "website": "https://geopg.ge",
  "phone": "555363136",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "geopg.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Electrik.ge",
  "website": "https://electrik.ge",
  "phone": "322054858",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "electrician_call",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "extras": [
    "electrical"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "electrik.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Elhome",
  "website": "https://elhome.ge",
  "phone": "571909478",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "electrical"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "elhome.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Amper",
  "website": "https://amper.ge",
  "phone": "577309305",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "electrical"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "amper.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "GL21",
  "website": "https://gl21.ge",
  "phone": "514481001",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "electrical",
    "aircon",
    "ventilation"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "gl21.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Uniserv",
  "website": "https://uniserv.ge",
  "phone": "511292934",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "electrical",
    "plumbing",
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "uniserv.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "SM Service",
  "website": "https://sm-service.ge",
  "phone": "555618555",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "washer_repair",
     "from": 30
    }
   ],
   "since": 2015,
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "sm-service.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "WasherFix",
  "website": "https://washerfix.ge",
  "phone": "550001611",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "21:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "washerfix.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Sarema",
  "website": "https://sarema.ge",
  "phone": "568959315",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "washer_repair",
     "from": 20
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "sarema.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "DrBoService",
  "website": "https://drboservice.com",
  "phone": "557162000",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "appliance_repair",
     "from": 40
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair",
    "heating",
    "aircon"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "drboservice.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Techno-Doctor",
  "website": "https://tbilisitehnodoc.tech",
  "phone": "592405555",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "20:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "tbilisitehnodoc.tech",
  "checked": "2026-12-07"
 },
 {
  "name": "Renew",
  "website": "https://renewservice.ge",
  "phone": "551122550",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "renewservice.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Tbilisi Service",
  "website": "https://tbilisi-service.info",
  "phone": "558554799",
  "services": [],
  "facts": {
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "appliance_repair",
    "heating",
    "aircon"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "tbilisi-service.info",
  "checked": "2026-12-07"
 },
 {
  "name": "Moxele",
  "website": "https://moxele.ge",
  "phone": "551183851",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-fri",
     "f": "10:00",
     "t": "22:00"
    },
    {
     "d": "sat",
     "f": "08:00",
     "t": "23:00"
    },
    {
     "d": "sun",
     "f": "08:00",
     "t": "23:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing",
    "heating",
    "appliance_repair"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "moxele.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Call Master",
  "website": "https://callmaster.ge",
  "phone": "591305454",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "heating_diag",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "callmaster.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Climat Comfort",
  "website": "https://climatcomforte.ge",
  "phone": "511156107",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "heating_diag",
     "from": 50
    }
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "21:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "climatcomforte.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Tbilisi Sakhelosno",
  "website": "https://sakhelosno.com",
  "phone": "322110111",
  "services": [],
  "facts": {
   "since": 2018,
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating",
    "plumbing",
    "electrical"
   ]
  },
  "source": "sakhelosno.com",
  "checked": "2026-12-07"
 },
 {
  "name": "MasterHub",
  "website": "https://masterhub.ge",
  "phone": "568740760",
  "services": [],
  "facts": {
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "plumbing",
    "electrical",
    "heating",
    "aircon",
    "appliance_repair"
   ]
  },
  "source": "masterhub.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Kalonkis Xelosani",
  "website": "https://kalonkisxelosani.com",
  "phone": "555149449",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "water_heater_repair",
     "from": 30
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "heating"
   ]
  },
  "source": "kalonkisxelosani.com",
  "checked": "2026-12-07"
 },
 {
  "name": "Woodman",
  "website": "https://woodman.ge",
  "phone": "571248784",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "parquet_sanding_m2",
     "from": 15
    }
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "19:00"
    }
   ],
   "extras": [
    "floor_work"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "woodman.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Kafelimetlaxi",
  "website": "https://kafelimetlaxi.ge",
  "phone": "555262353",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "18:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "tile_work"
   ]
  },
  "source": "kafelimetlaxi.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Euroremonti",
  "website": "https://euroremonti.ge",
  "phone": "574020030",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sun",
     "f": "10:00",
     "t": "20:00"
    }
   ],
   "extras": [
    "renovation",
    "finishing",
    "floor_work",
    "plumbing",
    "electrical"
   ]
  },
  "source": "euroremonti.ge",
  "checked": "2026-12-07"
 },
 {
  "name": "Maliari Pro",
  "website": "https://maliaripro.ge",
  "phone": "599513321",
  "services": [],
  "facts": {
   "extras": [
    "paint_work",
    "plaster_work"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "maliaripro.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Giperit Lesva",
  "website": "https://giperitlesva.ge",
  "phone": "574231440",
  "services": [],
  "facts": {
   "extras": [
    "plaster_work"
   ]
  },
  "source": "giperitlesva.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Grand Color",
  "website": "https://grandcolor.ge",
  "phone": "511203634",
  "services": [],
  "facts": {
   "extras": [
    "plaster_work"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "grandcolor.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Rencon",
  "website": "https://rencon.ge",
  "phone": "511290849",
  "services": [],
  "facts": {
   "extras": [
    "renovation",
    "finishing",
    "construction"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "rencon.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Lord",
  "website": "https://lord.ge",
  "phone": "511535998",
  "services": [],
  "facts": {
   "extras": [
    "renovation",
    "finishing",
    "drywall_work",
    "construction",
    "demolition",
    "roofing_work"
   ]
  },
  "source": "lord.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "AirFixer",
  "website": "https://airfixer.ge",
  "phone": "511305582",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "aircon_install",
     "from": 400
    },
    {
     "item": "aircon_clean",
     "from": 150
    }
   ],
   "areas": [
    "tbilisi_all"
   ],
   "extras": [
    "aircon"
   ],
   "channels": [
    "whatsapp",
    "telegram"
   ]
  },
  "source": "airfixer.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "VentService",
  "website": "https://ventservice.com.ge",
  "phone": "595001654",
  "services": [],
  "facts": {
   "prices": [
    {
     "item": "aircon_install",
     "from": 500
    }
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:30",
     "t": "21:30"
    }
   ],
   "areas": [
    "tbilisi_all",
    "tbilisi_suburbs"
   ],
   "extras": [
    "aircon",
    "ventilation"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "ventservice.com.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Kondicionerismontaji",
  "website": "https://kondicionerismontaji.ge",
  "phone": "558101402",
  "services": [],
  "facts": {
   "extras": [
    "aircon"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "kondicionerismontaji.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Coolness",
  "website": "https://coolness.ge",
  "phone": "598953360",
  "services": [],
  "facts": {
   "extras": [
    "aircon"
   ]
  },
  "source": "coolness.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Kondicioneris Sheketeba",
  "website": "https://kondicioneris-sheketeba.ge",
  "phone": "557969587",
  "services": [],
  "facts": {
   "hours": [
    {
     "d": "mon-sat",
     "f": "09:00",
     "t": "22:00"
    }
   ],
   "extras": [
    "aircon"
   ]
  },
  "source": "kondicioneris-sheketeba.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "MTL.Ge",
  "website": "https://mtl.ge",
  "phone": "597104610",
  "services": [],
  "facts": {
   "extras": [
    "window_work"
   ],
   "prices": [
    {
     "item": "window_small",
     "from": 180
    }
   ]
  },
  "source": "mtl.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "BatGlass",
  "website": "https://batglass.ge",
  "phone": "574544477",
  "services": [],
  "facts": {
   "extras": [
    "window_work"
   ],
   "prices": [
    {
     "item": "window_m2",
     "from": 270
    }
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ]
  },
  "source": "batglass.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Stroydom",
  "website": "https://stroydom.ge",
  "phone": "595605757",
  "services": [],
  "facts": {
   "extras": [
    "construction",
    "renovation",
    "plaster_work",
    "paint_work",
    "drywall_work",
    "window_work",
    "stairs_work",
    "demolition",
    "welding",
    "roofing_work"
   ],
   "prices": [
    {
     "item": "construction_m2",
     "from": 500
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "stroydom.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Consto Group",
  "website": "https://constogroup.com",
  "phone": "571183976",
  "services": [],
  "facts": {
   "extras": [
    "construction",
    "renovation",
    "stairs_work"
   ]
  },
  "source": "constogroup.com",
  "checked": "2026-12-08"
 },
 {
  "name": "Alumina",
  "website": "https://alumina.ge",
  "phone": "555746719",
  "services": [],
  "facts": {
   "extras": [
    "stairs_work"
   ]
  },
  "source": "alumina.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Etalon Remont",
  "website": "https://tbilisi.etalon-remont.com",
  "phone": "322006400",
  "services": [],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "prices": [
    {
     "item": "renovation_cosmetic_m2",
     "from": 69
    },
    {
     "item": "renovation_capital_m2",
     "from": 99
    }
   ]
  },
  "source": "tbilisi.etalon-remont.com",
  "checked": "2026-12-08"
 },
 {
  "name": "GOT-Project",
  "website": "https://remontge.com",
  "phone": "599895787",
  "services": [],
  "facts": {
   "extras": [
    "renovation",
    "finishing"
   ],
   "hours": [
    {
     "d": "mon-sat",
     "f": "10:00",
     "t": "20:00"
    }
   ],
   "prices": [
    {
     "item": "renovation_cosmetic_m2",
     "from": 250
    },
    {
     "item": "renovation_capital_m2",
     "from": 350
    }
   ]
  },
  "source": "remontge.com",
  "checked": "2026-12-08"
 },
 {
  "name": "Topmaster",
  "website": "https://topmaster.ge",
  "phone": "571054105",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "hours": "always",
   "prices": [
    {
     "item": "lock_replace",
     "from": 50
    },
    {
     "item": "lock_open",
     "from": 70
    }
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "topmaster.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Mr Ostati",
  "website": "https://mrostati.ge",
  "phone": "322053535",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "mrostati.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Mesakete",
  "website": "https://mesakete.ge",
  "phone": "504220220",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all",
    "tbilisi_suburbs"
   ]
  },
  "source": "mesakete.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Solomaster",
  "website": "https://solomaster.ge",
  "phone": "597606000",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "solomaster.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Unlock24",
  "website": "https://unlock24.ge",
  "phone": "574801144",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "channels": [
    "whatsapp",
    "viber"
   ]
  },
  "source": "unlock24.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Karisgageba",
  "website": "https://karisgageba.ge",
  "phone": "592404405",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ]
  },
  "source": "karisgageba.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Openadoor",
  "website": "https://openadoor.ge",
  "phone": "591188321",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ]
  },
  "source": "openadoor.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "CityWelder",
  "website": "https://citywelder.top",
  "phone": "558960601",
  "services": [],
  "facts": {
   "extras": [
    "welding"
   ],
   "prices": [
    {
     "item": "welding_job",
     "from": 150
    }
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "citywelder.top",
  "checked": "2026-12-08"
 },
 {
  "name": "Shemdughebeli",
  "website": "https://shemdughebeli.ge",
  "phone": "592136152",
  "services": [],
  "facts": {
   "extras": [
    "welding"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "shemdughebeli.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Stilo Furniture",
  "website": "https://stilofurniture.ge",
  "phone": "592125011",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom"
   ]
  },
  "source": "stilofurniture.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "BauRaum",
  "website": "https://bauraum.ge",
  "phone": "510101217",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom"
   ]
  },
  "source": "bauraum.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Interier",
  "website": "https://interier.ge",
  "phone": "511161622",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom"
   ]
  },
  "source": "interier.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Interna",
  "website": "https://interna.ge",
  "phone": "579702363",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom"
   ]
  },
  "source": "interna.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "IAM Furniture",
  "website": "https://iam.com.ge",
  "phone": "595991191",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom"
   ]
  },
  "source": "iam.com.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Allmaster",
  "website": "https://allmaster.ge",
  "phone": "599120056",
  "services": [],
  "facts": {
   "extras": [
    "furniture_custom",
    "roofing_work",
    "renovation",
    "window_work",
    "plaster_work",
    "construction"
   ]
  },
  "source": "allmaster.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Elitehome",
  "website": "https://elitehome.ge",
  "phone": "511727015",
  "services": [],
  "facts": {
   "extras": [
    "construction",
    "roofing_work"
   ]
  },
  "source": "elitehome.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Tool Rent Group",
  "website": "https://toolrentgroup.ge",
  "phone": "599806480",
  "services": [],
  "facts": {
   "extras": [
    "tool_rental"
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "toolrentgroup.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Contech Service",
  "website": "https://contechservice.ge",
  "phone": "551297711",
  "services": [],
  "facts": {
   "extras": [
    "equipment_rental",
    "tool_rental",
    "lift_rental"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "contechservice.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "RentMax",
  "website": "https://rentmax.ge",
  "phone": "595031132",
  "services": [],
  "facts": {
   "extras": [
    "scaffold_rental",
    "tool_rental"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "rentmax.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Walkers Rental Service",
  "website": "https://walkers.ge",
  "phone": "500052001",
  "services": [],
  "facts": {
   "extras": [
    "equipment_rental"
   ]
  },
  "source": "walkers.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Tools4Rent",
  "website": "https://tools4rent.ge",
  "phone": "322121303",
  "services": [],
  "facts": {
   "extras": [
    "tool_rental"
   ],
   "areas": [
    "tbilisi_all",
    "batumi"
   ]
  },
  "source": "tools4rent.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "UrbanRent",
  "website": "https://urbanrent.ge",
  "phone": "598708470",
  "services": [],
  "facts": {
   "extras": [
    "scaffold_rental",
    "lift_rental"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "urbanrent.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "WE DO",
  "website": "https://we-do.ge",
  "phone": "555520320",
  "services": [],
  "facts": {
   "extras": [
    "scaffold_rental",
    "lift_rental"
   ],
   "areas": [
    "tbilisi_all",
    "batumi",
    "kutaisi"
   ]
  },
  "source": "we-do.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Promalp",
  "website": "https://promalp.ge",
  "phone": "591063029",
  "services": [],
  "facts": {
   "extras": [
    "rope_access"
   ],
   "areas": [
    "georgia"
   ]
  },
  "source": "promalp.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "AlpiGeorgia",
  "website": "https://alpigeorgia.ge",
  "phone": "511228630",
  "services": [],
  "facts": {
   "extras": [
    "rope_access"
   ],
   "since": 2004
  },
  "source": "alpigeorgia.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Fanjris Remonti",
  "website": "https://fanjrisremonti.ge",
  "phone": "557505755",
  "services": [],
  "facts": {
   "extras": [
    "window_work"
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "09:00",
     "t": "21:00"
    }
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "fanjrisremonti.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Pickup.ge",
  "website": "https://pickup.com.ge",
  "phone": "595908680",
  "services": [
   "junk"
  ],
  "facts": {
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "pickup.com.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Dudu Service",
  "website": "https://duduservice.ge",
  "phone": "514673366",
  "services": [],
  "facts": {
   "extras": [
    "electrical",
    "plumbing"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "duduservice.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Kalatarent",
  "website": "https://kalatarent.ge",
  "phone": "575781785",
  "services": [],
  "facts": {
   "extras": [
    "lift_rental"
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "kalatarent.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Amwekalata.ge",
  "website": "https://amwekalata.ge",
  "phone": "555025302",
  "services": [],
  "facts": {
   "extras": [
    "lift_rental"
   ],
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "amwekalata.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Alpinistebi.ge",
  "website": "https://alpinistebi.ge",
  "phone": "591509411",
  "services": [],
  "facts": {
   "extras": [
    "rope_access"
   ],
   "hours": "always",
   "channels": [
    "whatsapp"
   ]
  },
  "source": "alpinistebi.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Saketi",
  "website": "https://saketi.ge",
  "phone": "555740730",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "prices": [
    {
     "item": "lock_open",
     "from": 50
    },
    {
     "item": "lock_replace",
     "from": 50
    }
   ],
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ],
   "channels": [
    "whatsapp",
    "viber"
   ]
  },
  "source": "saketi.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "JabaServices",
  "website": "https://jabaservices.ge",
  "phone": "555110310",
  "services": [],
  "facts": {
   "extras": [
    "locksmith"
   ],
   "since": 2012,
   "hours": "always",
   "areas": [
    "tbilisi_all"
   ]
  },
  "source": "jabaservices.ge",
  "checked": "2026-12-08"
 },
 {
  "name": "Interno",
  "website": "https://interno.ge",
  "phone": "551397733",
  "services": [],
  "facts": {
   "extras": [
    "flooring"
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "11:00",
     "t": "19:00"
    }
   ]
  },
  "source": "interno.ge, подборка Facebook",
  "checked": "2026-12-16"
 },
 {
  "name": "Monroom Gallery",
  "website": "https://monroom.ge",
  "phone": "511445556",
  "services": [],
  "facts": {
   "extras": [
    "plumbing_goods",
    "tiles_goods"
   ],
   "hours": [
    {
     "d": "mon-sun",
     "f": "11:00",
     "t": "19:00"
    }
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "monroom.ge, подборка Facebook",
  "checked": "2026-12-16"
 },
 {
  "name": "Kasta",
  "website": "https://kasta.ge",
  "phone": "558580033",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "kasta.ge, facebook.com/KastaFurnitureMaterials",
  "checked": "2026-12-16"
 },
 {
  "name": "Speckomforti",
  "website": "https://speckomforti.ge",
  "phone": "322110310",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ]
  },
  "source": "speckomforti.ge, подборка Facebook",
  "checked": "2026-12-16"
 },
 {
  "name": "Build Box",
  "website": "https://buildbox.ge",
  "phone": "511747447",
  "services": [],
  "facts": {
   "extras": [
    "building_materials"
   ],
   "channels": [
    "whatsapp"
   ]
  },
  "source": "buildbox.ge, facebook.com/buildbox.ge",
  "checked": "2026-12-16"
 }
];
