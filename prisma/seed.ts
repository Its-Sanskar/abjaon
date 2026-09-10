import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed for Health & Clinic Network Platform...');

  // 1. Clean existing records in reverse dependency order
  await prisma.auditLog.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.paymentInvoice.deleteMany({});
  await prisma.medicalReport.deleteMany({});
  await prisma.diagnosticRequest.deleteMany({});
  await prisma.prescriptionItem.deleteMany({});
  await prisma.prescription.deleteMany({});
  await prisma.diagnosis.deleteMany({});
  await prisma.consultation.deleteMany({});
  await prisma.appointment.deleteMany({});
  await prisma.doctorAvailabilitySlot.deleteMany({});
  await prisma.doctorClinicAssociation.deleteMany({});
  await prisma.clinicStaff.deleteMany({});
  await prisma.doctor.deleteMany({});
  await prisma.patient.deleteMany({});
  await prisma.clinic.deleteMany({});
  await prisma.city.deleteMany({});
  await prisma.user.deleteMany({});

  const passwordHash = await bcrypt.hash('DevPass123!', 10);

  // 2. Create Cities
  const cityChhindwara = await prisma.city.create({
    data: { name: 'Chhindwara', state: 'Madhya Pradesh', country: 'India' },
  });

  const cityJabalpur = await prisma.city.create({
    data: { name: 'Jabalpur', state: 'Madhya Pradesh', country: 'India' },
  });

  const cityBhopal = await prisma.city.create({
    data: { name: 'Bhopal', state: 'Madhya Pradesh', country: 'India' },
  });

  console.log('✅ Created 3 Regional Hub Cities');

  // 3. Create Clinics
  const clinicChhindwara1 = await prisma.clinic.create({
    data: {
      cityId: cityChhindwara.id,
      name: 'Chhindwara Central Health Clinic',
      clinicCode: 'CHN-01',
      addressLine: '45 Station Road, Near Bus Stand, Chhindwara',
      postalCode: '480001',
      latitude: 22.0574,
      longitude: 78.9382,
      phone: '+917162223344',
      email: 'contact@chhindwaraclinic.health.local',
      openingTime: '08:00',
      closingTime: '20:00',
      servicesOffered: JSON.stringify(['General Medicine', 'X-Ray', 'Blood Tests', 'ECG', 'Ultrasound']),
    },
  });

  const clinicChhindwara2 = await prisma.clinic.create({
    data: {
      cityId: cityChhindwara.id,
      name: 'Satpura Health Center',
      clinicCode: 'CHN-02',
      addressLine: '12 Parasia Road, Chhindwara',
      postalCode: '480002',
      latitude: 22.0620,
      longitude: 78.9450,
      phone: '+917162225566',
      email: 'care@satpurahealth.health.local',
      openingTime: '09:00',
      closingTime: '21:00',
      servicesOffered: JSON.stringify(['General Medicine', 'Pathology', 'Blood Tests']),
    },
  });

  const clinicJabalpur1 = await prisma.clinic.create({
    data: {
      cityId: cityJabalpur.id,
      name: 'Jabalpur Model Health Hub',
      clinicCode: 'JBP-01',
      addressLine: '108 Civic Center, Marhatal, Jabalpur',
      postalCode: '482002',
      latitude: 23.1815,
      longitude: 79.9864,
      phone: '+917612334455',
      email: 'care@jabalpurhub.health.local',
      openingTime: '08:00',
      closingTime: '22:00',
      servicesOffered: JSON.stringify(['General Medicine', 'X-Ray', 'CT Scan', 'Pathology', 'Cardiology', 'ECG']),
    },
  });

  const clinicBhopal1 = await prisma.clinic.create({
    data: {
      cityId: cityBhopal.id,
      name: 'Bhopal City Care Clinic',
      clinicCode: 'BPL-01',
      addressLine: '14 MP Nagar Zone 2, Bhopal',
      postalCode: '462011',
      latitude: 23.2332,
      longitude: 77.4343,
      phone: '+917552445566',
      email: 'info@bhopalcare.health.local',
      openingTime: '08:30',
      closingTime: '20:30',
      servicesOffered: JSON.stringify(['General Medicine', 'MRI', 'X-Ray', 'Blood Sugar', 'Kidney tests', 'Liver tests']),
    },
  });

  console.log('✅ Created 4 Partner Clinics');

  // 4. Create Master Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@health.local',
      phone: '+919000000001',
      passwordHash,
      role: 'MASTER_ADMIN',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  console.log('✅ Created Master Admin Account');

  // 5. Create Doctor Accounts
  const doctorUser1 = await prisma.user.create({
    data: {
      email: 'doctor.amit@health.local',
      phone: '+919000000011',
      passwordHash,
      role: 'DOCTOR',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  const doctor1 = await prisma.doctor.create({
    data: {
      userId: doctorUser1.id,
      fullName: 'Dr. Amit Verma',
      registrationNumber: 'MCI-2015-8842',
      medicalCouncil: 'Medical Council of India / MP Medical Council',
      qualifications: 'MBBS, MD (General Medicine)',
      specialization: 'General Physician',
      experienceYears: 11,
      consultationFee: 400.0,
      bio: 'Senior General Physician with expertise in tele-consultations, respiratory tract infections, fever management, and chronic disease stabilization.',
    },
  });

  const doctorUser2 = await prisma.user.create({
    data: {
      email: 'doctor.sneha@health.local',
      phone: '+919000000012',
      passwordHash,
      role: 'DOCTOR',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  const doctor2 = await prisma.doctor.create({
    data: {
      userId: doctorUser2.id,
      fullName: 'Dr. Sneha Kulkarni',
      registrationNumber: 'MCI-2018-4419',
      medicalCouncil: 'Maharashtra / MP Medical Council',
      qualifications: 'MBBS, DNB (Respiratory Medicine)',
      specialization: 'Pulmonologist',
      experienceYears: 8,
      consultationFee: 500.0,
      bio: 'Specialist in pulmonary health, asthma management, bronchitis, allergic rhinitis, and chest radiography review.',
    },
  });

  const doctorUser3 = await prisma.user.create({
    data: {
      email: 'doctor.rajesh@health.local',
      phone: '+919000000013',
      passwordHash,
      role: 'DOCTOR',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  const doctor3 = await prisma.doctor.create({
    data: {
      userId: doctorUser3.id,
      fullName: 'Dr. Rajesh Mehta',
      registrationNumber: 'MCI-2012-1055',
      medicalCouncil: 'MP Medical Council',
      qualifications: 'MBBS, MD, DM (Cardiology)',
      specialization: 'Cardiologist',
      experienceYears: 14,
      consultationFee: 650.0,
      bio: 'Interventional and tele-cardiology specialist focusing on hypertension, preventive heart care, ECG evaluation, and post-cardiac rehabilitation.',
    },
  });

  // Doctor-Clinic Associations
  await prisma.doctorClinicAssociation.createMany({
    data: [
      { doctorId: doctor1.id, clinicId: clinicChhindwara1.id },
      { doctorId: doctor1.id, clinicId: clinicJabalpur1.id },
      { doctorId: doctor2.id, clinicId: clinicChhindwara1.id },
      { doctorId: doctor2.id, clinicId: clinicChhindwara2.id },
      { doctorId: doctor2.id, clinicId: clinicBhopal1.id },
      { doctorId: doctor3.id, clinicId: clinicJabalpur1.id },
      { doctorId: doctor3.id, clinicId: clinicBhopal1.id },
    ],
  });

  console.log('✅ Created 3 Specialist Doctors & Associations');

  // 6. Create Clinic Staff & Clinic Admin Accounts
  const staffUser1 = await prisma.user.create({
    data: {
      email: 'staff.chhindwara@health.local',
      phone: '+919000000021',
      passwordHash,
      role: 'CLINIC_STAFF',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  await prisma.clinicStaff.create({
    data: {
      userId: staffUser1.id,
      clinicId: clinicChhindwara1.id,
      fullName: 'Pooja Deshmukh',
      designation: 'Senior Clinic Nurse & Operations Lead',
    },
  });

  const clinicAdminUser1 = await prisma.user.create({
    data: {
      email: 'admin.chhindwara@health.local',
      phone: '+919000000022',
      passwordHash,
      role: 'CLINIC_ADMIN',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  await prisma.clinicStaff.create({
    data: {
      userId: clinicAdminUser1.id,
      clinicId: clinicChhindwara1.id,
      fullName: 'Vikas Nair',
      designation: 'Clinic Operations Administrator',
    },
  });

  const staffUser2 = await prisma.user.create({
    data: {
      email: 'staff.jabalpur@health.local',
      phone: '+919000000023',
      passwordHash,
      role: 'CLINIC_STAFF',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  await prisma.clinicStaff.create({
    data: {
      userId: staffUser2.id,
      clinicId: clinicJabalpur1.id,
      fullName: 'Ramesh Gupta',
      designation: 'Diagnostics Technician & Staff',
    },
  });

  console.log('✅ Created Clinic Staff & Clinic Admins');

  // 7. Create Patient Accounts
  const patientUser1 = await prisma.user.create({
    data: {
      email: 'patient.rahul@health.local',
      phone: '+919000000031',
      passwordHash,
      role: 'PATIENT',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  const patient1 = await prisma.patient.create({
    data: {
      userId: patientUser1.id,
      cityId: cityChhindwara.id,
      fullName: 'Rahul Sharma',
      dateOfBirth: '1990-06-15',
      age: 34,
      gender: 'MALE',
      address: 'House No 14, Ward 7, Gulabra, Chhindwara',
      emergencyContact: '+919876543299',
      bloodGroup: 'B+',
      allergies: JSON.stringify(['None']),
      existingConditions: JSON.stringify(['Seasonal Bronchitis']),
      emergencyMedicalNotes: 'No known drug allergies.',
    },
  });

  const patientUser2 = await prisma.user.create({
    data: {
      email: 'patient.priya@health.local',
      phone: '+919000000032',
      passwordHash,
      role: 'PATIENT',
      status: 'ACTIVE',
      isPhoneVerified: true,
      isEmailVerified: true,
    },
  });

  const patient2 = await prisma.patient.create({
    data: {
      userId: patientUser2.id,
      cityId: cityChhindwara.id,
      fullName: 'Priya Singh',
      dateOfBirth: '1996-03-22',
      age: 28,
      gender: 'FEMALE',
      address: '22 Anand Nagar, Chhindwara',
      emergencyContact: '+919876543288',
      bloodGroup: 'O+',
      allergies: JSON.stringify(['Penicillin']),
      existingConditions: JSON.stringify([]),
      emergencyMedicalNotes: 'Allergic to Penicillin and Cephalosporins.',
    },
  });

  console.log('✅ Created 2 Patient Accounts');

  // 8. Generate Availability Slots for Tomorrow & Today
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const timeSlots = [
    { start: '09:00', end: '09:20' },
    { start: '09:20', end: '09:40' },
    { start: '09:40', end: '10:00' },
    { start: '10:00', end: '10:20' },
    { start: '10:20', end: '10:40' },
    { start: '10:40', end: '11:00' },
    { start: '11:00', end: '11:20' },
    { start: '11:20', end: '11:40' },
    { start: '11:40', end: '12:00' },
    { start: '14:00', end: '14:20' },
    { start: '14:20', end: '14:40' },
    { start: '14:40', end: '15:00' },
  ];

  for (const date of [today, tomorrow]) {
    for (const slot of timeSlots) {
      await prisma.doctorAvailabilitySlot.create({
        data: {
          doctorId: doctor1.id,
          clinicId: clinicChhindwara1.id,
          slotDate: date,
          startTime: slot.start,
          endTime: slot.end,
          isBooked: false,
        },
      });

      await prisma.doctorAvailabilitySlot.create({
        data: {
          doctorId: doctor2.id,
          clinicId: clinicChhindwara1.id,
          slotDate: date,
          startTime: slot.start,
          endTime: slot.end,
          isBooked: false,
        },
      });
    }
  }

  console.log('✅ Created 48 Availability Slots across Today and Tomorrow');

  // 9. Create a Sample Completed Historical Encounter & Medical Record for Rahul Sharma
  const historicalSlot = await prisma.doctorAvailabilitySlot.findFirst({
    where: { doctorId: doctor1.id, clinicId: clinicChhindwara1.id, slotDate: today, startTime: '09:00' },
  });

  if (historicalSlot) {
    await prisma.doctorAvailabilitySlot.update({
      where: { id: historicalSlot.id },
      data: { isBooked: true },
    });

    const appointment = await prisma.appointment.create({
      data: {
        appointmentNumber: 'APT-202608-0001',
        patientId: patient1.id,
        clinicId: clinicChhindwara1.id,
        doctorId: doctor1.id,
        slotId: historicalSlot.id,
        reasonForVisit: 'Persistent dry cough and mild fever for 3 days',
        status: 'COMPLETED',
        queueNumber: 1,
        bookedAt: new Date(Date.now() - 3600000 * 3),
        confirmedAt: new Date(Date.now() - 3600000 * 2.8),
        arrivedAt: new Date(Date.now() - 3600000 * 2.5),
        checkedInAt: new Date(Date.now() - 3600000 * 2.4),
        consultationStartedAt: new Date(Date.now() - 3600000 * 2),
        consultationEndedAt: new Date(Date.now() - 3600000 * 1.5),
        completedAt: new Date(Date.now() - 3600000 * 1),
      },
    });

    const consultation = await prisma.consultation.create({
      data: {
        appointmentId: appointment.id,
        patientId: patient1.id,
        doctorId: doctor1.id,
        clinicId: clinicChhindwara1.id,
        roomSessionId: 'room_chn01_apt0001_session',
        vitalsJson: JSON.stringify({ bp: '120/80', pulse: 76, temperature: '99.4 F', spo2: 98, weightKg: 70 }),
        chiefComplaint: 'Persistent dry cough, mild fever, and throat irritation',
        symptomsJson: JSON.stringify(['Dry Cough', 'Fever', 'Throat Irritation']),
        clinicalObservations: 'Bilateral mild rhonchi. Throat mildly congested. No acute distress.',
        doctorNotes: 'Patient advised to drink warm fluids, avoid cold exposure, and take prescribed medication.',
        followUpInstructions: 'Review in 3 days if fever does not subside or breathlessness develops.',
        followUpDate: tomorrow,
      },
    });

    await prisma.diagnosis.create({
      data: {
        consultationId: consultation.id,
        patientId: patient1.id,
        doctorId: doctor1.id,
        icd10Code: 'J20.9',
        diagnosisTitle: 'Acute Bronchitis',
        clinicalDescription: 'Acute viral bronchitis with mild bronchial reactivity.',
        severity: 'MILD',
        isChronic: false,
      },
    });

    const prescription = await prisma.prescription.create({
      data: {
        consultationId: consultation.id,
        appointmentId: appointment.id,
        patientId: patient1.id,
        doctorId: doctor1.id,
        clinicId: clinicChhindwara1.id,
        prescriptionCode: 'RX-202608-0001',
        generalInstructions: 'Take after meals. Drink adequate fluids. Rest for 2 days.',
        followUpDate: tomorrow,
      },
    });

    await prisma.prescriptionItem.createMany({
      data: [
        {
          prescriptionId: prescription.id,
          medicineName: 'Amoxicillin + Clavulanic Acid 625mg',
          genericName: 'Amoxicillin/Clavulanate',
          dosage: '1 Tablet (625mg)',
          frequency: '1-0-1 (Twice daily)',
          duration: '5 days',
          timingRelation: 'AFTER_FOOD',
          specialInstructions: 'Complete full 5-day course.',
        },
        {
          prescriptionId: prescription.id,
          medicineName: 'Paracetamol 650mg',
          genericName: 'Acetaminophen',
          dosage: '1 Tablet (650mg)',
          frequency: 'SOS (As needed)',
          duration: '3 days',
          timingRelation: 'AFTER_FOOD',
          specialInstructions: 'Take only if temperature exceeds 100°F.',
        },
        {
          prescriptionId: prescription.id,
          medicineName: 'Levocetirizine 5mg',
          genericName: 'Levocetirizine Dihydrochloride',
          dosage: '1 Tablet (5mg)',
          frequency: '0-0-1 (Once at bedtime)',
          duration: '5 days',
          timingRelation: 'AFTER_FOOD',
          specialInstructions: 'May cause mild drowsiness.',
        },
      ],
    });

    const diagnosticRequest = await prisma.diagnosticRequest.create({
      data: {
        consultationId: consultation.id,
        appointmentId: appointment.id,
        patientId: patient1.id,
        doctorId: doctor1.id,
        clinicId: clinicChhindwara1.id,
        category: 'IMAGING',
        testName: 'Chest X-Ray (PA View)',
        urgency: 'ROUTINE',
        clinicalNotes: 'Evaluate lower lung zones for infiltrate.',
        status: 'COMPLETED',
      },
    });

    await prisma.medicalReport.create({
      data: {
        diagnosticRequestId: diagnosticRequest.id,
        appointmentId: appointment.id,
        patientId: patient1.id,
        doctorId: doctor1.id,
        clinicId: clinicChhindwara1.id,
        testName: 'Chest X-Ray (PA View)',
        testType: 'IMAGING',
        originalFileName: 'Chest_XRay_PA_Rahul_Sharma.pdf',
        storageKey: 'reports/chn-01/2026/report_xray_rahul_0001.pdf',
        fileMimeType: 'application/pdf',
        fileSizeBytes: 245800,
        fileChecksumSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        technicianNotes: 'Lung fields clear. Cardiac shadow normal. Costophrenic angles sharp.',
        uploadedByUserId: staffUser1.id,
        reportDate: today,
      },
    });

    await prisma.paymentInvoice.create({
      data: {
        appointmentId: appointment.id,
        patientId: patient1.id,
        clinicId: clinicChhindwara1.id,
        invoiceNumber: 'INV-202608-0001',
        consultationFee: 400.0,
        diagnosticCharges: 350.0,
        clinicServiceFee: 50.0,
        totalAmount: 800.0,
        status: 'PAID',
        paymentMethod: 'UPI',
        transactionRef: 'UPI-REF-9922883311',
        paidAt: new Date(Date.now() - 3600000 * 2.4),
      },
    });

    console.log('✅ Created Sample Completed Clinical Encounter, Diagnosis, Rx, X-Ray Report & Invoice');
  }

  console.log('🎉 Database seeding completed successfully with zero errors!');
}

main()
  .catch((e) => {
    console.error('❌ Error during database seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
