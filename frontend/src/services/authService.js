import api from './api';
import { autenticarLocal } from '../constants/usuariosMock';

// Mismo formato de error que axios, para que LoginForm lo trate igual (401 / 403)
const errorDeLogin = (status) => Object.assign(new Error('Login rechazado'), { response: { status } });

const resultadoLocal = (local) => {
  if (local?.estado === 'inactivo') throw errorDeLogin(403);
  if (local?.estado === 'incorrecto') throw errorDeLogin(401);
  if (local?.estado === 'ok') return { token: `local-${local.user.id}`, user: local.user };
  return null;
};

// Devuelve { token, user }.
// Las cuentas creadas en el frontend (residentes, nuevos usuarios) se validan con el mock
// hasta que el backend las tenga; las del seed (usuario1..3) se validan en la API.
// Si el backend no responde (apagado o sin conexion), las del seed tambien se validan
// con el mock, para que el sistema funcione solo con el frontend.
export async function login(usuario, password) {
  const local = resultadoLocal(autenticarLocal(usuario, password));
  if (local) return local;

  try {
    const { data } = await api.post('/auth/login', { usuario, password }, { timeout: 8000 });
    return data;
  } catch (error) {
    if (error.response) throw error; // el backend respondio (401, 403...): se respeta
    const sinBackend = resultadoLocal(autenticarLocal(usuario, password, { sinBackend: true }));
    if (sinBackend) return sinBackend;
    throw error;
  }
}
