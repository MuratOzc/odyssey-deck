/// DDC/CI I2C frame encoder and decoder used by the raw NVAPI I2C transport.
pub const HOST_ADDRESS: u8 = 0x51;
pub const DISPLAY_ADDRESS: u8 = 0x6E;
pub const VCP_REPLY_LENGTH: usize = 11;

const REPLY_CHECKSUM_SEED: u8 = 0x50;
const GET_VCP_REQUEST: u8 = 0x01;
const GET_VCP_REPLY: u8 = 0x02;
const SET_VCP_REQUEST: u8 = 0x03;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VcpReply {
    Value { current: u16, maximum: u16 },
    Unsupported,
    Invalid,
}

pub fn encode_get_vcp(code: u8) -> Vec<u8> {
    encode(&[GET_VCP_REQUEST, code])
}

pub fn encode_set_vcp(code: u8, value: u16) -> Vec<u8> {
    encode(&[
        SET_VCP_REQUEST,
        code,
        ((value >> 8) & 0xFF) as u8,
        (value & 0xFF) as u8,
    ])
}

/// Host address byte is sent as the I2C register address, not inside the frame payload.
pub fn encode(message: &[u8]) -> Vec<u8> {
    let mut frame = Vec::with_capacity(message.len() + 2);
    frame.push(0x80 | (message.len() as u8));
    frame.extend_from_slice(message);
    let mut checksum = DISPLAY_ADDRESS ^ HOST_ADDRESS;
    for &b in &frame {
        checksum ^= b;
    }
    frame.push(checksum);
    frame
}

pub fn decode_vcp_reply(reply: &[u8], code: u8) -> VcpReply {
    let Some(payload) = extract_payload(reply) else {
        return VcpReply::Invalid;
    };
    if payload.len() != 8 || payload[0] != GET_VCP_REPLY || payload[2] != code {
        return VcpReply::Invalid;
    }
    if payload[1] != 0 {
        return VcpReply::Unsupported;
    }
    let maximum = ((payload[4] as u16) << 8) | (payload[5] as u16);
    let current = ((payload[6] as u16) << 8) | (payload[7] as u16);
    VcpReply::Value { current, maximum }
}

fn extract_payload(reply: &[u8]) -> Option<&[u8]> {
    if reply.len() < 3 || reply[0] != DISPLAY_ADDRESS || (reply[1] & 0x80) == 0 {
        return None;
    }
    let length = (reply[1] & 0x7F) as usize;
    if length + 3 > reply.len() {
        return None;
    }
    let mut checksum = REPLY_CHECKSUM_SEED;
    for &b in &reply[..length + 2] {
        checksum ^= b;
    }
    if checksum != reply[length + 2] {
        return None;
    }
    Some(&reply[2..2 + length])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_get_vcp_e2_with_valid_checksum() {
        let frame = encode_get_vcp(0xE2);
        assert_eq!(frame.len(), 4);
        assert_eq!(frame[0], 0x82);
        assert_eq!(frame[1], 0x01);
        assert_eq!(frame[2], 0xE2);
        assert_eq!(frame[3], DISPLAY_ADDRESS ^ HOST_ADDRESS ^ 0x82 ^ 0x01 ^ 0xE2);
    }

    #[test]
    fn encodes_set_vcp_e3_big_endian() {
        let frame = encode_set_vcp(0xE3, 0x0210);
        assert_eq!(frame[0], 0x84);
        assert_eq!(frame[1], 0x03);
        assert_eq!(frame[2], 0xE3);
        assert_eq!(frame[3], 0x02);
        assert_eq!(frame[4], 0x10);
        let expected = DISPLAY_ADDRESS ^ HOST_ADDRESS ^ 0x84 ^ 0x03 ^ 0xE3 ^ 0x02 ^ 0x10;
        assert_eq!(frame[5], expected);
    }

    #[test]
    fn decodes_valid_vcp_reply() {
        let mut reply = vec![0x6E, 0x88, 0x02, 0x00, 0xE2, 0x00, 0x00, 0x7F, 0x39, 0x03];
        let chk = reply.iter().fold(0x50u8, |acc, &b| acc ^ b);
        reply.push(chk);
        assert_eq!(
            decode_vcp_reply(&reply, 0xE2),
            VcpReply::Value {
                current: 0x3903,
                maximum: 0x007F
            }
        );
    }

    #[test]
    fn rejects_bad_checksum_and_detects_unsupported() {
        let mut reply = vec![0x6E, 0x88, 0x02, 0x01, 0xE2, 0x00, 0x00, 0x00, 0x00, 0x00];
        let chk = reply.iter().fold(0x50u8, |acc, &b| acc ^ b);
        reply.push(chk);
        assert_eq!(decode_vcp_reply(&reply, 0xE2), VcpReply::Unsupported);

        reply[10] ^= 0xFF;
        assert_eq!(decode_vcp_reply(&reply, 0xE2), VcpReply::Invalid);
    }
}
