use std::ffi::c_void;
use std::ptr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use libloading::Library;

use crate::protocol::ddc_frame::{
    decode_vcp_reply, encode_get_vcp, encode_set_vcp, VcpReply, DISPLAY_ADDRESS, HOST_ADDRESS,
    VCP_REPLY_LENGTH,
};

// Stable function IDs from NVIDIA's public nvapi_interface.h.
const ID_INITIALIZE: u32 = 0x0150_E828;
const ID_ENUM_PHYSICAL_GPUS: u32 = 0xE5AC_921F;
const ID_GET_CONNECTED_DISPLAY_IDS: u32 = 0x0078_DBA2;
const ID_GET_GPU_AND_OUTPUT_ID_FROM_DISPLAY_ID: u32 = 0x112B_A1A5;
const ID_I2C_READ: u32 = 0x2FDE_12C5;
const ID_I2C_WRITE: u32 = 0xE812_EB07;

const MAX_GPUS: usize = 64;
const I2C_SPEED_DEFAULT: u32 = 0xFFFF;
const FLAG_UNCACHED: u32 = 0x1;
const FLAG_CONNECTED: u32 = 1 << 6;

const COMMAND_INTERVAL_MS: u64 = 50;
const READ_ATTEMPTS: usize = 2;

type QueryInterfaceFn = unsafe extern "C" fn(u32) -> *const c_void;
type InitializeFn = unsafe extern "C" fn() -> i32;
type EnumPhysicalGpusFn = unsafe extern "C" fn(*mut *mut c_void, *mut u32) -> i32;
type GetConnectedDisplayIdsFn =
    unsafe extern "C" fn(*mut c_void, *mut NvDisplayIdsV3, *mut u32, u32) -> i32;
type GetGpuAndOutputIdFn = unsafe extern "C" fn(u32, *mut *mut c_void, *mut u32) -> i32;
type I2cTransferFn = unsafe extern "C" fn(*mut c_void, *mut NvI2cInfoV3) -> i32;

#[repr(C)]
#[derive(Clone, Copy)]
struct NvDisplayIdsV3 {
    version: u32,
    connector_type: u32,
    display_id: u32,
    flags: u32,
}

#[repr(C)]
struct NvI2cInfoV3 {
    version: u32,
    display_mask: u32,
    is_ddc_port: u8,
    i2c_dev_address: u8,
    _pad0: [u8; 6],
    reg_address: *mut u8,
    reg_addr_size: u32,
    _pad1: u32,
    data: *mut u8,
    size: u32,
    i2c_speed: u32,
    i2c_speed_khz: u32,
    port_id_set: u8,
    port_id: u8,
    _pad2: [u8; 10],
}

const fn make_version(size: usize, ver: u32) -> u32 {
    (size as u32) | (ver << 16)
}

#[derive(Clone, Copy, Debug)]
pub struct NvOutput {
    pub gpu: *mut c_void,
    pub output_mask: u32,
    pub display_id: u32,
}

// SAFETY: NVIDIA GPU handles are opaque driver handles valid across threads when serialized.
unsafe impl Send for NvOutput {}
unsafe impl Sync for NvOutput {}

pub struct NvApi {
    _lib: Library,
    enum_physical_gpus: EnumPhysicalGpusFn,
    get_connected_display_ids: GetConnectedDisplayIdsFn,
    get_gpu_and_output_id: GetGpuAndOutputIdFn,
    i2c_read: I2cTransferFn,
    i2c_write: I2cTransferFn,
}

// SAFETY: NvApi holds immutable DLL function pointers and the loaded library handle.
unsafe impl Send for NvApi {}
unsafe impl Sync for NvApi {}

impl NvApi {
    pub fn load() -> Option<Arc<Self>> {
        unsafe {
            let lib = Library::new("nvapi64.dll").ok()?;
            let query_sym = lib
                .get::<QueryInterfaceFn>(b"nvapi_QueryInterface\0")
                .ok()?;
            let query: QueryInterfaceFn = *query_sym;

            let init_ptr = query(ID_INITIALIZE);
            if init_ptr.is_null() {
                return None;
            }
            let init_fn: InitializeFn = std::mem::transmute(init_ptr);
            if init_fn() != 0 {
                return None;
            }

            let resolve = |id: u32| -> Option<*const c_void> {
                let p = query(id);
                if p.is_null() {
                    None
                } else {
                    Some(p)
                }
            };

            let enum_physical_gpus: EnumPhysicalGpusFn =
                std::mem::transmute(resolve(ID_ENUM_PHYSICAL_GPUS)?);
            let get_connected_display_ids: GetConnectedDisplayIdsFn =
                std::mem::transmute(resolve(ID_GET_CONNECTED_DISPLAY_IDS)?);
            let get_gpu_and_output_id: GetGpuAndOutputIdFn =
                std::mem::transmute(resolve(ID_GET_GPU_AND_OUTPUT_ID_FROM_DISPLAY_ID)?);
            let i2c_read: I2cTransferFn = std::mem::transmute(resolve(ID_I2C_READ)?);
            let i2c_write: I2cTransferFn = std::mem::transmute(resolve(ID_I2C_WRITE)?);

            Some(Arc::new(Self {
                _lib: lib,
                enum_physical_gpus,
                get_connected_display_ids,
                get_gpu_and_output_id,
                i2c_read,
                i2c_write,
            }))
        }
    }

    pub fn connected_display_ids(&self) -> Vec<u32> {
        let mut gpus: [*mut c_void; MAX_GPUS] = [ptr::null_mut(); MAX_GPUS];
        let mut gpu_count: u32 = 0;
        let status = unsafe { (self.enum_physical_gpus)(gpus.as_mut_ptr(), &mut gpu_count) };
        if status != 0 {
            return Vec::new();
        }

        let mut result = Vec::new();
        for &gpu in gpus.iter().take((gpu_count as usize).min(MAX_GPUS)) {
            let mut count: u32 = 0;
            let status = unsafe {
                (self.get_connected_display_ids)(gpu, ptr::null_mut(), &mut count, FLAG_UNCACHED)
            };
            if status != 0 || count == 0 {
                continue;
            }

            let mut ids = vec![
                NvDisplayIdsV3 {
                    version: make_version(std::mem::size_of::<NvDisplayIdsV3>(), 3),
                    connector_type: 0,
                    display_id: 0,
                    flags: 0,
                };
                count as usize
            ];
            let status = unsafe {
                (self.get_connected_display_ids)(
                    gpu,
                    ids.as_mut_ptr(),
                    &mut count,
                    FLAG_UNCACHED,
                )
            };
            if status != 0 {
                continue;
            }

            for item in ids.iter().take(count as usize) {
                if (item.flags & FLAG_CONNECTED) != 0 {
                    result.push(item.display_id);
                }
            }
        }
        result
    }

    pub fn output(&self, display_id: u32) -> Option<NvOutput> {
        let mut gpu: *mut c_void = ptr::null_mut();
        let mut output_mask: u32 = 0;
        let status = unsafe { (self.get_gpu_and_output_id)(display_id, &mut gpu, &mut output_mask) };
        if status != 0 || gpu.is_null() {
            return None;
        }
        Some(NvOutput {
            gpu,
            output_mask,
            display_id,
        })
    }

    pub fn ddc_write(&self, output: NvOutput, frame: &[u8]) -> bool {
        let mut buf = frame.to_vec();
        self.transfer(self.i2c_write, output, Some(HOST_ADDRESS), &mut buf)
    }

    pub fn ddc_read(&self, output: NvOutput, buffer: &mut [u8]) -> bool {
        self.transfer(self.i2c_read, output, None, buffer)
    }

    fn transfer(
        &self,
        func: I2cTransferFn,
        output: NvOutput,
        register: Option<u8>,
        buffer: &mut [u8],
    ) -> bool {
        let mut reg_byte = register.unwrap_or(0);
        let mut info = NvI2cInfoV3 {
            version: make_version(std::mem::size_of::<NvI2cInfoV3>(), 3),
            display_mask: output.output_mask,
            is_ddc_port: 1,
            i2c_dev_address: DISPLAY_ADDRESS,
            _pad0: [0; 6],
            reg_address: if register.is_some() {
                &mut reg_byte as *mut u8
            } else {
                ptr::null_mut()
            },
            reg_addr_size: if register.is_some() { 1 } else { 0 },
            _pad1: 0,
            data: buffer.as_mut_ptr(),
            size: buffer.len() as u32,
            i2c_speed: I2C_SPEED_DEFAULT,
            i2c_speed_khz: 0,
            port_id_set: 0,
            port_id: 0,
            _pad2: [0; 10],
        };
        let status = unsafe { func(output.gpu, &mut info as *mut NvI2cInfoV3) };
        status == 0
    }
}

pub struct NvApiChannel {
    nv_api: Arc<NvApi>,
    output: NvOutput,
    last_command_at: Option<Instant>,
}

impl NvApiChannel {
    pub fn new(nv_api: Arc<NvApi>, output: NvOutput) -> Self {
        Self {
            nv_api,
            output,
            last_command_at: None,
        }
    }

    pub fn display_id(&self) -> u32 {
        self.output.display_id
    }

    pub fn get(&mut self, code: u8) -> Option<u16> {
        self.get_with_max(code).map(|(current, _)| current)
    }

    pub fn get_with_max(&mut self, code: u8) -> Option<(u16, u16)> {
        for _ in 0..READ_ATTEMPTS {
            if !self.send(&encode_get_vcp(code)) {
                continue;
            }
            let mut reply = [0u8; VCP_REPLY_LENGTH];
            if !self.nv_api.ddc_read(self.output, &mut reply) {
                continue;
            }
            match decode_vcp_reply(&reply, code) {
                VcpReply::Value { current, maximum } => return Some((current, maximum)),
                VcpReply::Unsupported => return None,
                VcpReply::Invalid => {}
            }
        }
        None
    }

    pub fn set(&mut self, code: u8, value: u16) -> bool {
        self.send(&encode_set_vcp(code, value))
    }

    fn send(&mut self, frame: &[u8]) -> bool {
        if let Some(last) = self.last_command_at {
            let elapsed = last.elapsed();
            let interval = Duration::from_millis(COMMAND_INTERVAL_MS);
            if elapsed < interval {
                std::thread::sleep(interval - elapsed);
            }
        }
        let ok = self.nv_api.ddc_write(self.output, frame);
        self.last_command_at = Some(Instant::now());
        std::thread::sleep(Duration::from_millis(COMMAND_INTERVAL_MS));
        ok
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::mem::{offset_of, size_of};

    #[test]
    fn nvapi_struct_abi_layout_matches_64bit_headers() {
        assert_eq!(size_of::<NvDisplayIdsV3>(), 16);
        assert_eq!(offset_of!(NvDisplayIdsV3, version), 0);
        assert_eq!(offset_of!(NvDisplayIdsV3, display_id), 8);
        assert_eq!(offset_of!(NvDisplayIdsV3, flags), 12);

        assert_eq!(size_of::<NvI2cInfoV3>(), 64);
        assert_eq!(offset_of!(NvI2cInfoV3, version), 0);
        assert_eq!(offset_of!(NvI2cInfoV3, display_mask), 4);
        assert_eq!(offset_of!(NvI2cInfoV3, is_ddc_port), 8);
        assert_eq!(offset_of!(NvI2cInfoV3, i2c_dev_address), 9);
        assert_eq!(offset_of!(NvI2cInfoV3, reg_address), 16);
        assert_eq!(offset_of!(NvI2cInfoV3, reg_addr_size), 24);
        assert_eq!(offset_of!(NvI2cInfoV3, data), 32);
        assert_eq!(offset_of!(NvI2cInfoV3, size), 40);
        assert_eq!(offset_of!(NvI2cInfoV3, i2c_speed), 44);
    }
}
