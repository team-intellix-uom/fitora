-- Member numbers now come from SequenceService (tenant_sequences). Start each gym's MEM counter at
-- its highest number so far, so existing numbers are never handed out again.
INSERT INTO tenant_sequences (tenant_id, prefix, period, last_value)
SELECT tenant_id, 'MEM', 0, max(member_seq)
FROM member
GROUP BY tenant_id
ON CONFLICT (tenant_id, prefix, period)
    DO UPDATE SET last_value = GREATEST(tenant_sequences.last_value, EXCLUDED.last_value);
