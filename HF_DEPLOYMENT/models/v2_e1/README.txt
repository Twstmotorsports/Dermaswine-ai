DERMASWINE V2 — E1 POLICY 2

Architecture: YOLOv8s
Input size: 320
Classes: 4
Models required during inference: 1

Classes:
0 = Exudative Epidermitis
1 = Healthy
2 = Sarcoptic Mange
3 = Swine Pox

Application-only result:
-1 = Inconclusive

INFERENCE CONFIGURATION

Confidence floor: 0.001
NMS IoU: 0.7
Maximum detections: 300

Extract maximum surviving confidence per class.
Missing detections receive score 0.

DECISION POLICY

1. Find highest-scoring disease among IDs 0, 2, 3.
2. Calculate gap between highest and second-highest disease.
3. Accept disease when score >= 0.20 and gap >= 0.05.
4. Otherwise accept Healthy when Healthy score >= 0.85
   and highest disease score < 0.20.
5. Otherwise return Inconclusive.

Healthy means no visible signs of supported diseases
detected, not confirmation that pig is disease-free.

ROLLBACK

Use rollback_config.json with same best.pt checkpoint.
No model replacement required for policy rollback.

LIMITATIONS

Policy 2 selected using validation data.
Independent field validation remains pending.
Previous Policy 1 test metrics must not be attributed
to Policy 2.

Model cannot independently confirm pig presence,
reject every unsupported disease, or establish
clinical diagnosis.

Input quality and non-pig rejection require separate
application validation.

STAGING ONLY. NOT APPROVED FOR PRODUCTION.
