let page = 1;

let response = await fetchPatients(page);

let patients = response.data ?? response.patients;

let hasNext = false;

if (response.pagination) {
    hasNext = response.pagination.hasNext;
} else {
    hasNext =
        response.current_page * response.per_page >= response.total_records
            ? false
            : true;
}
while (hasNext) {
    page = page + 1;
    response = await fetchPatients(page);
    patients.push(...(response.data ?? response.patients));
    if (response.pagination) {
        hasNext = response.pagination.hasNext;
    } else {
        hasNext =
            response.current_page * response.per_page >= response.total_records
                ? false
                : true;
    }
}

let risks = [];

risks = patients.map((patient, index) => {
    return generatePatientRisk(patient);
});

let high_risk_patients = [];
let fever_patients = [];
let data_quality_issues = [];

risks.forEach((risk) => {
    if (risk.total_risk >= 4) {
        high_risk_patients.push(risk.patient_id);
    }
    if (risk.has_fever) {
        fever_patients.push(risk.patient_id);
    }
    if (risk.data_issues) {
        data_quality_issues.push(risk.patient_id);
    }
});

const results = {
    high_risk_patients,
    fever_patients,
    data_quality_issues,
};

console.log(results)

fetch('https://assessment.ksensetech.com/api/submit-assessment', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': "ak_f1b5c543be27a00eb76ffb50ad0c4c7f82a9270610347935"
  },
  body: JSON.stringify(results)
})
.then(response => response.json())
.then(data => {
  console.log('Assessment Results:', data);
});

async function fetchPatients(page) {
    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            const response = await fetch(
                `https://assessment.ksensetech.com/api/patients?page=${page}`,
                {
                    method: "get",
                    headers: {
                        "Content-Type": "application/json",
                        "x-api-key":
                            "ak_f1b5c543be27a00eb76ffb50ad0c4c7f82a9270610347935",
                    },
                }
            );
            console.log(response.status);
            if (response.status == 429) {
                if (attempt < 4) {
                    await sleep((attempt + 2) ** 2 * 2000);
                    continue;
                }
            }
            if (response.status >= 500 && response.status < 600) {
                if (attempt < 4) {
                    await sleep(3000 * attempt);
                    continue;
                }
            }
            return response.json();
        } catch (error) {
            if (attempt < 4) {
                await sleep(3000 * attempt);
                continue;
            }
        }
    }
}

function generatePatientRisk(patient) {
    let bp_risk = 0;
    let fever_risk = 0;
    let age_risk = 0;
    let invalid_data = false;
    try {
        const [systolic, diastolic] = patient.blood_pressure.split("/");
        bp_risk = parseBPRisk(systolic, diastolic);
        if (bp_risk === false) {
            bp_risk = 0;
            invalid_data = true;
        }
    } catch {
        bp_risk = 0;
        invalid_data = true;
    }
    fever_risk = parseTempRisk(patient.temperature);
    if (fever_risk === false) {
        fever_risk = 0;
        invalid_data = true;
    }
    age_risk = parseAgeRisk(patient.age);
    if (age_risk === false) {
        age_risk = 0;
        invalid_data = true;
    }

    const total_risk = bp_risk + fever_risk + age_risk;

    return {
        patient_id: patient.patient_id,
        total_risk,
        has_fever: fever_risk >= 1 ? true : false,
        data_issues: invalid_data,
    };
}

function parseBPRisk(systolic, diastolic) {
    try {
        systolic = parseInt(systolic);
        diastolic = parseInt(diastolic);
        if (Number.isNaN(systolic) || Number.isNaN(diastolic)) {
            invalid_data = true;
            return false;
        } else if (systolic < 120 && diastolic < 80) {
            return 0;
        } else if (120 <= systolic <= 129 && diastolic < 80) {
            return 1;
        } else if (130 <= systolic <= 139 && 80 <= diastolic <= 89) {
            return 2;
        } else if (systolic >= 140 || diastolic >= 90) {
            return 3;
        }
    } catch {
        return false;
    }
}

function parseTempRisk(temp) {
    if (typeof temp !== "number") {
        return false;
    } else if (temp <= 99.5) {
        return 0;
    } else if (99.6 <= temp && temp <= 100.9) {
        return 1;
    } else if (temp >= 101.0) {
        return 2;
    }
}

function parseAgeRisk(age) {
    if (typeof age !== "number") {
        return false;
    } else if (age < 40) {
        return 0;
    } else if (40 <= age && age <= 65) {
        return 1;
    } else if (age > 65) {
        return 2;
    }
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
